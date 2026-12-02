// ─── Đọc file Excel số đo NCC gửi kèm lô (DIMENSION DATA) ────────────────────
//
// Mẫu của SUNPLA (file "<mã> Ngày dd.mm.yyyy.xlsx" trong docs\Format ncc\…\SUNPLA): sheet đầu,
//   D3 = mã bản vẽ · L11 = ngày đo (yyyymmdd) · L12 = ngày sản xuất (yyyymmdd)
//   từ dòng 15: B = vị trí bản vẽ · E/F = giới hạn bản vẽ · H/I = giới hạn RS của NCC · K = CAV No. · L/M/N = giá trị đo.
// Cùng quy tắc với scripts/import_iqc.py (read_ncc) của bản c-QMS. NCC khác mẫu → báo không đọc được.

import type { Cell } from 'exceljs';

export interface NccReadResult {
  fileName: string;
  part: string | null;
  measured: string | null;
  produced: string | null;
  points: Record<string, number[]>;
  /** CAV No. (cột K) của từng giá trị, song song `points`; undefined khi file không ghi CAV. */
  cavs?: Record<string, (number | null)[]>;
}

export class NccReadError extends Error {}

function textOf(cell: Cell): string {
  const v = cell.value as unknown;
  if (v == null) return '';
  if (typeof v === 'object') {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: string };
    if (o.richText) return o.richText.map((r) => r.text).join('').trim();
    if ('result' in o) return o.result == null ? '' : String(o.result).trim();
    if (o.text) return String(o.text).trim();
  }
  if (v instanceof Date) return v.toISOString().slice(0, 10).replace(/-/g, '');
  return String(v).trim();
}

function numOf(cell: Cell): number | null {
  const t = textOf(cell).replace(',', '.');
  if (!t || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

const ymd = (t: string) => (/^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : null);

export async function readNccFile(file: File): Promise<NccReadResult> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new NccReadError('not-xlsx');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new NccReadError('empty');
  const points: Record<string, number[]> = {};
  const cavs: Record<string, (number | null)[]> = {};
  let anyCav = false;
  const last = Math.min(ws.rowCount, 600);
  for (let r = 15; r <= last; r++) {
    const row = ws.getRow(r);
    const pos = textOf(row.getCell(2)).replace(/\.0$/, '');
    if (!pos) continue;
    const cav = numOf(row.getCell(11));
    for (const c of [12, 13, 14]) {
      const v = numOf(row.getCell(c));
      if (v == null) continue;
      (points[pos] ??= []).push(v);
      (cavs[pos] ??= []).push(cav != null ? Math.round(cav) : null);
      if (cav != null) anyCav = true;
    }
  }
  const result: NccReadResult = {
    fileName: file.name,
    part: textOf(ws.getCell('D3')) || null,
    measured: ymd(textOf(ws.getCell('L11'))),
    produced: ymd(textOf(ws.getCell('L12'))),
    points,
    cavs: anyCav ? cavs : undefined,
  };
  if (Object.keys(points).length === 0) throw new NccReadError('no-points');
  return result;
}

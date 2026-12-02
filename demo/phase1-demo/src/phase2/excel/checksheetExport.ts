// ─── Xuất phiếu đo ra đúng file checksheet Excel của khách ───────────────────
//
// Ô ghi số của từng hạng mục (ô mẫu 1 + ô cuối khối + chiều chạy dọc / ngang) lấy từ real.json (templates.cells),
// dựng bởi export_template_cells.py của bản c-QMS. Số mẫu thứ k ghi vào ô thứ k theo chiều chạy, đi qua ô gộp.
// ExcelJS không giữ macro → file .xlsm xuất ra là .xlsx.

import type { Worksheet } from 'exceljs';
import { displayName } from '../store';
import type { CellValue, P2Product, P2Sheet } from '../types';
import { judgeValue } from '../logic';
import { templateOf } from '../data/catalog';

type Cells = { sheet: string; direction: 'vertical' | 'horizontal' | null; items: { cell: string | null; blockEnd: string | null }[]; header: { source: string; valueCell: string }[] };

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function columnIndexOf(letters: string): number {
  return letters.toUpperCase().split('').reduce((sum, c) => sum * 26 + (c.charCodeAt(0) - 64), 0);
}
export function parseAddress(a: string): { row: number; col: number } | null {
  const m = a.replace(/\$/g, '').match(/^([A-Z]+)(\d+)$/i);
  return m ? { row: Number(m[2]), col: columnIndexOf(m[1]) } : null;
}

function spanOf(ws: Worksheet) {
  const spans = new Map<string, { rows: number; cols: number }>();
  for (const merge of (ws.model as { merges?: string[] }).merges ?? []) {
    const [a, b] = merge.split(':');
    const s = parseAddress(a);
    const e = parseAddress(b ?? a);
    if (s && e) spans.set(`${s.row}:${s.col}`, { rows: e.row - s.row + 1, cols: e.col - s.col + 1 });
  }
  return (row: number, col: number) => spans.get(`${row}:${col}`) ?? { rows: 1, cols: 1 };
}

/** Ô ghi số theo checksheet form của mã (ô gắn trên từng hạng mục, theo thứ tự hạng mục). */
export const cellsOf = (p: P2Product): Cells | null => {
  const f = p.form;
  if (!f || !f.direction || !p.items.some((it) => it.cell)) return null;
  return { sheet: f.sheet ?? '', direction: f.direction, items: p.items.map((it) => ({ cell: it.cell ?? null, blockEnd: it.blockEnd ?? null })), header: f.header };
};

/** Ô của mẫu 1…n của hạng mục thứ `index` (theo thứ tự form). */
export function sampleCells(ws: Worksheet, cells: Cells, index: number, n: number): { row: number; col: number }[] {
  const def = cells.items[index];
  const first = def?.cell ? parseAddress(def.cell) : null;
  if (!first) return [];
  const end = def.blockEnd ? parseAddress(def.blockEnd) : null;
  const span = spanOf(ws);
  const vertical = cells.direction === 'vertical';
  const out: { row: number; col: number }[] = [];
  let pos = { ...first };
  for (let k = 0; k < n; k++) {
    if (end && (vertical ? pos.row > end.row : pos.col > end.col)) break;
    out.push({ ...pos });
    const s = span(pos.row, pos.col);
    pos = vertical ? { row: pos.row + s.rows, col: pos.col } : { row: pos.row, col: pos.col + s.cols };
  }
  return out;
}

/** Dữ liệu ghi vào file mẫu: phiếu Phase 2 hoặc lô OQC (Data xuất hàng). */
export interface ExportInput {
  code: string;
  lotNo: string;
  qty: number;
  sampleCount: number;
  inspector: string;
  approver: string;
  /** yyyy-mm-dd hoặc ISO. */
  date: string;
  values: Record<string, CellValue[]>;
}

export const inputOfSheet = (sheet: P2Sheet): ExportInput => ({
  code: sheet.code,
  lotNo: sheet.lotNo,
  qty: sheet.qty,
  sampleCount: sheet.sampleCount,
  inspector: displayName(sheet.assignee),
  approver: sheet.status === 'approved' ? displayName(sheet.approvals.filter((a) => a.action === 'approve').at(-1)?.by ?? '') : '',
  date: sheet.completedAt ?? sheet.createdAt,
  values: sheet.values,
});

function headerValue(source: string, x: ExportInput, p: P2Product): string | number | null {
  switch (source) {
    case 'productCode':
      return p.code.split(' · ')[0];
    case 'productName':
      return p.name;
    case 'productModel':
      return p.model ?? null;
    case 'lotNo':
      return x.lotNo;
    case 'lotQty':
      return x.qty;
    case 'sampleCount':
      return x.sampleCount;
    case 'sheetCode':
      return x.code;
    case 'inspectorName':
      return x.inspector || null;
    case 'approver':
      return x.approver || null;
    case 'judgement': {
      const ng = p.items.some((it) => (x.values[it.key] ?? []).some((v) => judgeValue(it, v) === 'ng'));
      return ng ? 'NG' : 'OK';
    }
    case 'inspectedDate': {
      const d = new Date(x.date);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    }
    default:
      return null;
  }
}

/** Ghi số đo + thông tin chung vào đúng file mẫu của khách. */
export async function exportToTemplate(x: ExportInput, p: P2Product): Promise<{ blob: Blob; fileName: string; sheetName: string }> {
  const tpl = templateOf(p);
  const cells = cellsOf(p);
  if (!tpl || !cells) throw new Error('no-template');
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const res = await fetch(tpl.file);
  await wb.xlsx.load(await res.arrayBuffer());
  const ws = (cells.sheet && wb.getWorksheet(cells.sheet)) || wb.worksheets[0];
  p.items.forEach((it, i) => {
    const vals = x.values[it.key] ?? [];
    sampleCells(ws, cells, i, vals.length).forEach((c, k) => {
      const v = vals[k];
      if (v === null || v === undefined) return;
      ws.getRow(c.row).getCell(c.col).value = v;
    });
  });
  for (const h of cells.header) {
    const v = headerValue(h.source, x, p);
    const a = parseAddress(h.valueCell);
    if (v != null && a) ws.getRow(a.row).getCell(a.col).value = v;
  }
  const buf = await wb.xlsx.writeBuffer();
  return { blob: new Blob([buf], { type: XLSX_MIME }), fileName: `${x.code}.xlsx`, sheetName: ws.name };
}

export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

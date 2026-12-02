// ─── "AI đọc checksheet" của bản demo ────────────────────────────────────────
//
// Không gọi dịch vụ AI: nhận ra 2 mẫu checksheet thật của Sinfonia và đọc đúng ô (port từ bản c-QMS):
//   - Báo cáo nhập kho IQC: sheet có dòng "Vị trí", hạng mục theo cột, mẫu chạy xuống, dòng Giới hạn trên / dưới.
//   - Phiếu kiểm tra xuất hàng OQC (Brother): hạng mục theo dòng 14–40, mẫu No.1–5 ở AK…BA.
// File khác mẫu → báo không đọc được, người dùng khai báo tay.

import type { Cell, Worksheet } from 'exceljs';
import { parseSpecLimits } from '@/mock/data/master';
import { displayText, loadWorkbook } from './workbookReader';

export interface AiItem {
  no: string;
  name: string;
  spec: string;
  kind: 'measure' | 'confirm';
  lsl: number | null;
  usl: number | null;
  tool: string;
  cell: string;
  blockEnd: string;
  direction: 'vertical' | 'horizontal';
  confidence: number;
}

export interface AiReading {
  sheetName: string;
  layout: 'iqc' | 'oqc';
  header: { label: string; value: string; cell: string }[];
  items: AiItem[];
  /** Thông tin mã đọc được từ khối tiêu đề (để tạo mã hàng). */
  fields: { code: string; name: string; partner: string; model: string; customerPartNo: string; rev: string };
  /** Ô thông tin phiếu để ghi khi xuất ngược (như headerFields của c-QMS). */
  exportHeader: { source: string; valueCell: string }[];
  direction: 'vertical' | 'horizontal';
}

export class AiReadError extends Error {}

function letterOf(column: number): string {
  let s = '';
  for (let i = column + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

function cleanText(cell: Cell): string {
  if (cell.isMerged && cell.master.address !== cell.address) return '';
  return displayText(cell).replace(/\s+/g, ' ').trim();
}
const textAt = (ws: Worksheet, row: number, column: number) => cleanText(ws.getRow(row).getCell(column + 1));
const textOf = (ws: Worksheet, a: string) => cleanText(ws.getCell(a));
function numberOf(text: string): number | null {
  const m = text.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function findRow(ws: Worksheet, from: number, prefix: string): number | null {
  for (let row = from; row <= Math.min(ws.rowCount, 300); row++) if (textAt(ws, row, 0).toLowerCase().startsWith(prefix.toLowerCase())) return row;
  return null;
}

function readIqc(ws: Worksheet): AiItem[] | null {
  const head = findRow(ws, 1, 'Vị trí');
  if (head === null) return null;
  const uslRow = findRow(ws, head + 1, 'Giới hạn trên');
  const lslRow = findRow(ws, head + 1, 'Giới hạn dưới');
  if (uslRow === null) return null;
  const first = head + 5;
  const sampleCol = [1, 2, 3, 4, 5].find((c) => numberOf(textAt(ws, first, c)) !== null);
  if (sampleCol === undefined) return null;
  const items: AiItem[] = [];
  for (let c = sampleCol + 1; c < 60; c++) {
    const pos = textAt(ws, head, c);
    if (!pos) continue;
    const size = textAt(ws, head + 1, c);
    const tol = textAt(ws, head + 2, c);
    const name = textAt(ws, head + 3, c);
    const tool = textAt(ws, head + 4, c);
    const usl = numberOf(textAt(ws, uslRow, c));
    const lsl = lslRow === null ? null : numberOf(textAt(ws, lslRow, c));
    const confirm = numberOf(size) === null;
    const L = letterOf(c);
    items.push({
      no: pos,
      name: name || size,
      spec: [size, tol].filter(Boolean).join(' '),
      kind: confirm ? 'confirm' : 'measure',
      usl: confirm ? null : usl,
      lsl: confirm || tol.toUpperCase().includes('MAX') ? null : lsl,
      tool,
      cell: `${L}${first}`,
      blockEnd: `${L}${uslRow - 1}`,
      direction: 'vertical',
      confidence: confirm || usl !== null || lsl !== null ? 92 : 60,
    });
  }
  return items.length ? items : null;
}

function readOqc(ws: Worksheet): AiItem[] | null {
  if (!textOf(ws, 'A4').replace(/\s/g, '').toUpperCase().startsWith('MCA')) return null;
  const items: AiItem[] = [];
  let method = '';
  for (let row = 14; row <= 40; row++) {
    const no = textOf(ws, `A${row}`);
    const name = ['B', 'E', 'H', 'I'].map((l) => textOf(ws, `${l}${row}`)).filter(Boolean).join(' ');
    const spec = ['R', 'S', 'U'].map((l) => textOf(ws, `${l}${row}`)).filter(Boolean).join(' ');
    const m = textOf(ws, `Z${row}`);
    method = m === '' || m === '↓' ? method : m;
    if (!no || !(name || spec)) continue;
    const lim = spec ? parseSpecLimits(spec) : null;
    items.push({
      no,
      name: name || spec,
      spec,
      kind: lim ? 'measure' : 'confirm',
      lsl: lim?.lsl ?? null,
      usl: lim?.usl ?? null,
      tool: method,
      cell: `AK${row}`,
      blockEnd: `BA${row}`,
      direction: 'horizontal',
      confidence: lim ? 90 : 75,
    });
  }
  return items.length ? items : null;
}

const IQC_HEADER: [string, string][] = [['A4', 'H4'], ['AB4', 'AK4'], ['A16', 'G16'], ['AN3', 'AV3']];
const OQC_HEADER: [string, string][] = [['A3', 'A4'], ['K3', 'K4'], ['AA3', 'AA4'], ['O6', 'O7'], ['O9', 'O10']];

// Ô ghi thông tin phiếu khi xuất (cùng vị trí như cấu hình c-QMS cho 2 mẫu này).
const IQC_EXPORT = [
  { source: 'productCode', valueCell: 'H4' }, { source: 'productName', valueCell: 'AK4' }, { source: 'sheetCode', valueCell: 'AT1' },
  { source: 'lotQty', valueCell: 'AV3' }, { source: 'inspectedDate', valueCell: 'H7' }, { source: 'sampleCount', valueCell: 'AX7' }, { source: 'lotNo', valueCell: 'G16' },
];
const OQC_EXPORT = [
  { source: 'productModel', valueCell: 'A4' }, { source: 'productName', valueCell: 'AA4' }, { source: 'judgement', valueCell: 'A8' }, { source: 'lotNo', valueCell: 'O7' },
  { source: 'inspectedDate', valueCell: 'AC7' }, { source: 'lotQty', valueCell: 'O10' }, { source: 'approver', valueCell: 'AQ8' }, { source: 'inspectorName', valueCell: 'AX8' },
];

/** Tên khách ở dòng tiêu đề trên cùng (vd "Brother Industries"). */
function customerOf(ws: Worksheet): string {
  for (let r = 1; r <= 3; r++) for (let c = 0; c < 60; c++) {
    const t = textAt(ws, r, c);
    if (/industries|co\.,? ?ltd|corporation|株式会社/i.test(t)) return t.split(/\s+/)[0].toUpperCase();
  }
  return '';
}

export async function readChecksheet(file: Blob): Promise<AiReading> {
  const wb = await loadWorkbook(file);
  for (const ws of wb.worksheets.filter((w) => w.state === 'visible')) {
    const iqc = readIqc(ws);
    if (iqc) {
      return {
        sheetName: ws.name, layout: 'iqc', items: iqc, direction: 'vertical', exportHeader: IQC_EXPORT,
        header: IQC_HEADER.map(([l, v]) => ({ label: textOf(ws, l), value: textOf(ws, v), cell: v })).filter((h) => h.label),
        fields: { code: textOf(ws, 'H4'), name: textOf(ws, 'AK4'), partner: textOf(ws, 'H3'), model: '', customerPartNo: '', rev: textOf(ws, 'W4') },
      };
    }
    const oqc = readOqc(ws);
    if (oqc) {
      // K4 dạng "D00APE-001 (D16A18097011A)": mã khách + mã bản vẽ SMTV trong ngoặc.
      const k4 = textOf(ws, 'K4');
      const inner = k4.match(/\(([^)]+)\)/)?.[1] ?? '';
      return {
        sheetName: ws.name, layout: 'oqc', items: oqc, direction: 'horizontal', exportHeader: OQC_EXPORT,
        header: OQC_HEADER.map(([l, v]) => ({ label: textOf(ws, l), value: textOf(ws, v), cell: v })).filter((h) => h.label),
        fields: {
          code: inner.replace(/[A-Z]$/, '') || k4.split(/\s+/)[0],
          name: textOf(ws, 'AA4'),
          partner: customerOf(ws),
          model: textOf(ws, 'A4'),
          customerPartNo: k4.split(/[\s(]+/)[0],
          rev: inner.match(/[A-Z]$/)?.[0] ?? '',
        },
      };
    }
  }
  throw new AiReadError('unreadable');
}

// ─── Phase 2 — phán định, thống kê, AQL SMTV, so NCC ─────────────────────────

import { componentLots, lotHeader } from '@/mock/data/iqcDetail';
import { parseSpecLimits } from '@/mock/data/master';
import type { CellValue, P2Item, P2Product, P2Sheet, Verdict } from './types';

// ─── Phán định 1 giá trị ─────────────────────────────────────────────────────
// Quy tắc của báo cáo nhập kho thật (F01-Q-QC-PR-005): ○ trong 80% dung sai · △ ngoài 80% · ✕ ngoài dung sai.
// Giới hạn 1 phía (MAX / "trở xuống" / "trở lên"): chỉ ○ / ✕.

export function judgeValue(item: P2Item, v: CellValue): Verdict | null {
  if (v === null || v === undefined) return null;
  if (v === 'OK') return 'ok';
  if (v === 'NG') return 'ng';
  const { lsl, usl } = item;
  if (lsl != null && v < lsl) return 'ng';
  if (usl != null && v > usl) return 'ng';
  if (lsl != null && usl != null) {
    const mid = (lsl + usl) / 2;
    if (Math.abs(v - mid) > 0.8 * ((usl - lsl) / 2) + 1e-12) return 'warn';
  }
  return 'ok';
}

export const worstOf = (vs: (Verdict | null)[]): Verdict | null =>
  vs.includes('ng') ? 'ng' : vs.includes('warn') ? 'warn' : vs.some((v) => v === 'ok') ? 'ok' : null;

export const SYMBOL: Record<Verdict, string> = { ok: '○', warn: '△', ng: '✕' };

/** Số mẫu của 1 hạng mục: ngoại quan / OK-NG theo số mẫu ngoại quan, hạng mục đo số theo số mẫu kích thước. */
export const samplesFor = (sheet: Pick<P2Sheet, 'sampleCount' | 'dimCount' | 'visualCount'>, item: P2Item) =>
  item.kind === 'confirm' ? (sheet.visualCount ?? sheet.sampleCount) : (sheet.dimCount ?? sheet.sampleCount);

/** Kết quả từng hạng mục + tổng phiếu. */
export function sheetVerdicts(product: P2Product, sheet: P2Sheet) {
  const byItem: Record<string, Verdict | null> = {};
  let filled = 0;
  let total = 0;
  for (const it of product.items) {
    const vals = sheet.values[it.key] ?? [];
    total += samplesFor(sheet, it);
    filled += vals.filter((v) => v !== null && v !== undefined).length;
    byItem[it.key] = worstOf(vals.map((v) => judgeValue(it, v)));
  }
  const all = Object.values(byItem);
  return {
    byItem,
    filled,
    total,
    done: filled >= total,
    ngItems: product.items.filter((it) => byItem[it.key] === 'ng'),
    warnItems: product.items.filter((it) => byItem[it.key] === 'warn'),
    overall: worstOf(all),
  };
}

/** Hạng mục NG / △ chưa có biện pháp đối sách. */
export function missingCountermeasures(product: P2Product, sheet: P2Sheet): P2Item[] {
  const v = sheetVerdicts(product, sheet);
  return [...v.ngItems, ...v.warnItems].filter((it) => !sheet.countermeasures[it.key]);
}

// ─── Thống kê ────────────────────────────────────────────────────────────────

export interface Stats {
  n: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
  range: number;
  cp: number | null;
  cpk: number | null;
}

export function statsOf(values: number[], lsl: number | null, usl: number | null): Stats | null {
  const n = values.length;
  if (n === 0) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const min = Math.min(...values);
  const max = Math.max(...values);
  let cp: number | null = null;
  let cpk: number | null = null;
  if (sd > 0) {
    if (lsl != null && usl != null) {
      cp = (usl - lsl) / (6 * sd);
      cpk = Math.min(usl - mean, mean - lsl) / (3 * sd);
    } else if (usl != null) cpk = (usl - mean) / (3 * sd);
    else if (lsl != null) cpk = (mean - lsl) / (3 * sd);
  }
  return { n, mean, sd, min, max, range: max - min, cp, cpk };
}

export const numbersOf = (vals: CellValue[] | undefined): number[] =>
  (vals ?? []).filter((v): v is number => typeof v === 'number');

export const fmtNum = (v: number | null | undefined, d = 3) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));

/** Số chữ số thập phân hợp với dung sai của hạng mục. */
export function decimalsOf(item: P2Item): number {
  const span = item.lsl != null && item.usl != null ? item.usl - item.lsl : Math.abs(item.usl ?? item.lsl ?? 1);
  if (span >= 20) return 1;
  if (span < 0.01) return 5;
  return 3;
}

// ─── AQL theo hướng dẫn SMTV (mục 10) ────────────────────────────────────────
// Bảng số mẫu (Đạt 0 · Trả 1) — Sơ bộ / Thông thường / Kỹ; "Sơ bộ" = mức Nới lỏng.
// Lưu đồ "Follow chart": lô đầu khuôn mới Kỹ → 3 lô OK → Thông thường → 10 lô OK → Nới lỏng → 5 lô OK →
// đánh giá rủi ro (F01-G-QC-PR-010) → miễn kiểm (chỉ mã trong danh sách đã duyệt). 1 lô NG → về Kỹ.

export type Severity = 'tightened' | 'normal' | 'reduced';
export const SEVERITIES: Severity[] = ['reduced', 'normal', 'tightened'];

export interface AqlRules {
  lotBreak: number;
  rows: Record<'small' | 'large', Record<Severity, { visual: number; dimension: number }>>;
  tightenedToNormal: number;
  normalToReduced: number;
  reducedToExempt: number;
}

export const DEFAULT_AQL: AqlRules = {
  lotBreak: 35000,
  rows: {
    small: { reduced: { visual: 20, dimension: 5 }, normal: { visual: 50, dimension: 13 }, tightened: { visual: 80, dimension: 20 } },
    large: { reduced: { visual: 30, dimension: 13 }, normal: { visual: 50, dimension: 32 }, tightened: { visual: 80, dimension: 50 } },
  },
  tightenedToNormal: 3,
  normalToReduced: 10,
  reducedToExempt: 5,
};

export interface AqlStep {
  lotId: number;
  date: string;
  lotNo: string;
  qty: number;
  accepted: boolean;
  severity: Severity;
  switchedTo?: Severity;
}

export interface AqlState {
  steps: AqlStep[];
  next: Severity;
  streak: number;
  /** Đang Nới lỏng và đủ số lô OK → đủ điều kiện đánh giá rủi ro để vào miễn kiểm. */
  exemptReady: boolean;
  /** Số lô OK còn thiếu để chuyển mức tiếp. */
  toNext: number | null;
}

/** Chạy lưu đồ trên lịch sử lô nhập của Phase 1 (12 tháng gần nhất, cũ → mới). */
export function aqlStateOf(componentId: number, rules: AqlRules): AqlState {
  const lots = componentLots(componentId, 400).reverse();
  let sev: Severity = 'tightened';
  let streak = 0;
  const steps: AqlStep[] = lots.map((lot) => {
    const h = lotHeader(lot);
    const accepted = lot.result !== 'ng';
    const step: AqlStep = { lotId: lot.id, date: lot.date, lotNo: h.lotLabel, qty: h.lotQuantity, accepted, severity: sev };
    streak = accepted ? streak + 1 : 0;
    let to: Severity | undefined;
    if (!accepted) {
      if (sev !== 'tightened') to = 'tightened';
    } else if (sev === 'tightened' && streak >= rules.tightenedToNormal) to = 'normal';
    else if (sev === 'normal' && streak >= rules.normalToReduced) to = 'reduced';
    if (to) {
      step.switchedTo = to;
      sev = to;
      streak = 0;
    }
    return step;
  });
  const next = sev as Severity;
  const need = next === 'tightened' ? rules.tightenedToNormal : next === 'normal' ? rules.normalToReduced : rules.reducedToExempt;
  return { steps, next, streak, exemptReady: next === 'reduced' && streak >= rules.reducedToExempt, toNext: Math.max(0, need - streak) };
}

export function samplePlan(rules: AqlRules, sev: Severity, qty: number) {
  const band = qty > rules.lotBreak ? 'large' : 'small';
  const row = rules.rows[band][sev];
  return { band, dimension: Math.min(row.dimension, Math.max(1, qty)), visual: Math.min(row.visual, Math.max(1, qty)) };
}

// ─── So NCC ⇄ nội bộ đo ────────────────────────────────────────────────────────

export interface NccCompareRow {
  item: P2Item;
  ncc: Stats | null;
  ours: Stats | null;
  /** Lệch trung bình theo % dung sai (nội bộ − NCC). */
  diffPct: number | null;
  /** Lệch > 10% dung sai hoặc NCC có giá trị ngoài spec. */
  flag: boolean;
  nccOut: number;
}

export function nccCompare(product: P2Product, sheet: P2Sheet): NccCompareRow[] {
  if (!sheet.ncc) return [];
  return product.items
    .filter((it) => it.kind === 'measure')
    .map((item) => {
      const nv = sheet.ncc!.points[item.no] ?? [];
      const ncc = statsOf(nv, item.lsl, item.usl);
      const ours = statsOf(numbersOf(sheet.values[item.key]), item.lsl, item.usl);
      const tol = item.lsl != null && item.usl != null ? item.usl - item.lsl : null;
      const diffPct = ncc && ours && tol ? ((ours.mean - ncc.mean) / tol) * 100 : null;
      const nccOut = nv.filter((v) => judgeValue(item, v) === 'ng').length;
      return { item, ncc, ours, diffPct, nccOut, flag: (diffPct != null && Math.abs(diffPct) > 10) || nccOut > 0 };
    })
    .filter((r) => r.ncc);
}

// ─── Quy cách chữ → giới hạn (bảng sửa hạng mục) ─────────────────────────────
// Hiểu: "11.2 ±0.03" · "Ф10.4 +0.15/-0.1" · "364+20/0" · "0.1 MAX" · "12 MIN" · "≤ 0.2" · "192Ω±10％" ·
// "0.00294 Nm trở xuống" · "100MΩ trở lên" · "52° +2/-2". Không hiểu → null (người dùng nhập LSL / USL tay).


export function parseSpecText(spec: string): { nominal: number | null; lsl: number | null; usl: number | null; unit: string } | null {
  const raw = spec.trim();
  if (!raw) return null;
  const deg = /°/.test(raw);
  const s = raw.replace(/[ФфφΦØ⌀]/g, '').replace(/°/g, '').replace(/,/g, '.').trim();
  const unit = deg ? '°' : /N\s*$|lực/i.test(s) ? 'N' : 'mm';
  let m = s.match(/^([\d.]+)\s*(?:MAX|以下)$/i) ?? s.match(/^[≤<]=?\s*([\d.]+)$/);
  if (m) return { nominal: null, lsl: null, usl: Number(m[1]), unit };
  m = s.match(/^([\d.]+)\s*(?:MIN|以上)$/i) ?? s.match(/^[≥>]=?\s*([\d.]+)$/);
  if (m) return { nominal: null, lsl: Number(m[1]), usl: null, unit };
  const r = parseSpecLimits(s);
  return r ? { ...r, unit: deg ? '°' : r.unit } : null;
}

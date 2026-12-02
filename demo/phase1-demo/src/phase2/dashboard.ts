// ─── Phase 2 — số liệu Trang chủ (theo màn Trang chủ c-QMS) ──────────────────
//
// Nguồn: lô IQC / OQC / IPQC của Phase 1 (mock, cùng số liệu Wall) + phiếu Phase 2 chưa duyệt xong.
// Phiếu Phase 2 đã duyệt đã thành lô Phase 1 (PHASE2_LOTS) nên không đếm 2 lần.
// Mục tiêu NG lấy từ Mục tiêu QC trong Cài đặt Phase 1 (100 − % OK mục tiêu).

import type { Dayjs } from 'dayjs';
import { lotHeader, lotMeasures, lotsBetween } from '@/mock/data/iqcDetail';
import { dimSamples, oqcLotNo, oqcLotsBetween } from '@/mock/data/oqcDetail';
import { ipqcItems, ipqcLotsBetween, skuOfLot } from '@/mock/data/ipqcDetail';
import { IQC_COMPONENTS, OQC_PRODUCTS, supplierById } from '@/mock/data/master';
import { PHASE2_LOTS, type IpqcLot, type IqcLot, type OqcLot } from '@/mock/data/lots';
import { targets } from '@/mock/handlers/wall';
import { MACHINE_NAMES, productById, productForSheet } from './data/catalog';
import { judgeValue, numbersOf, sheetVerdicts, statsOf } from './logic';
import { controlLimits, type Subgroup } from './spc';
import type { InspType, P2Item, P2Product, P2Sheet } from './types';

// ─── Kỳ xem ──────────────────────────────────────────────────────────────────

export type PeriodMode = 'week' | 'month' | 'custom';
export interface Period {
  mode: PeriodMode;
  from: Dayjs;
  to: Dayjs;
}

export function periodOf(mode: Exclude<PeriodMode, 'custom'>, anchor: Dayjs): Period {
  if (mode === 'week') {
    const from = anchor.subtract((anchor.day() + 6) % 7, 'day').startOf('day');
    return { mode, from, to: from.add(6, 'day') };
  }
  return { mode, from: anchor.startOf('month'), to: anchor.endOf('month').startOf('day') };
}

export function shiftPeriod(p: Period, dir: 1 | -1): Period {
  if (p.mode === 'week') return periodOf('week', p.from.add(dir * 7, 'day'));
  if (p.mode === 'month') return periodOf('month', p.from.add(dir, 'month'));
  const days = p.to.diff(p.from, 'day') + 1;
  return { mode: 'custom', from: p.from.add(dir * days, 'day'), to: p.to.add(dir * days, 'day') };
}

export const previousPeriod = (p: Period) => shiftPeriod(p, -1);
const iso = (d: Dayjs) => d.format('YYYY-MM-DD');

// ─── Bản ghi phiếu thống nhất ────────────────────────────────────────────────

export type RecordStatus = 'done' | 'measuring' | 'waiting';

export interface DashRecord {
  key: string;
  type: InspType;
  date: string;
  /** Thời điểm phát hiện NG (để sắp danh sách). */
  at: string;
  product: P2Product;
  code: string;
  lotNo: string;
  /** Nhóm để chia NG: NCC (IQC) · line (OQC) · máy (IPQC). */
  group: string;
  shift: string | null;
  status: RecordStatus;
  ng: boolean;
  ngCells: number;
  ngItems: string[];
  link: string;
  phase2: boolean;
  /** Lô Phase 1 gốc / phiếu Phase 2 — để lấy số đo theo hạng mục. */
  src: { kind: 'iqc'; lot: IqcLot } | { kind: 'oqc'; lot: OqcLot } | { kind: 'ipqc'; lot: IpqcLot } | { kind: 'p2'; sheet: P2Sheet };
}

const IQC_PRODUCT = new Map(IQC_COMPONENTS.map((c) => [c.id, `iqc-${c.id}`]));
const OQC_PRODUCT = new Map(OQC_PRODUCTS.map((p) => [p.id, `oqc-${p.id}`]));

export function recordsOf(from: Dayjs, to: Dayjs, sheets: P2Sheet[], type: InspType | ''): DashRecord[] {
  const f = iso(from);
  const t = iso(to);
  const out: DashRecord[] = [];
  if (!type || type === 'IQC') {
    for (const lot of lotsBetween(f, t)) {
      // Phase 2 chỉ tính mã thật; lô của mã mẫu Phase 1 bỏ qua.
      const product = productById(IQC_PRODUCT.get(lot.componentId)!);
      if (!product) continue;
      const h = lotHeader(lot);
      const p2 = PHASE2_LOTS.get(lot.id);
      out.push({
        key: `iqc-${lot.id}`,
        type: 'IQC',
        date: lot.date,
        at: `${lot.date}T08:00`,
        product,
        code: p2?.sheetCode ?? h.reportNo,
        lotNo: h.lotLabel,
        group: supplierById(IQC_COMPONENTS.find((c) => c.id === lot.componentId)!.supplierId).code,
        shift: null,
        status: 'done',
        ng: lot.result === 'ng',
        ngCells: lot.ngCount,
        ngItems: lot.result === 'ng' ? lotMeasures(lot).filter((m) => m.verdict === 'ng').map((m) => `#${m.dim.code} ${m.dim.name}`) : [],
        link: `/iqc/phieu/${lot.id}`,
        phase2: !!p2,
        src: { kind: 'iqc', lot },
      });
    }
  }
  if (!type || type === 'OQC') {
    for (const lot of oqcLotsBetween(f, t)) {
      const product = productById(OQC_PRODUCT.get(lot.productId)!);
      if (!product) continue;
      const p2 = PHASE2_LOTS.get(lot.id);
      out.push({
        key: `oqc-${lot.id}`,
        type: 'OQC',
        date: lot.date,
        at: `${lot.date}T15:00`,
        product,
        code: p2?.sheetCode ?? oqcLotNo(lot),
        lotNo: oqcLotNo(lot),
        group: p2 ? 'CWT-CQMS' : lot.line,
        shift: null,
        status: 'done',
        ng: lot.result === 'ng',
        ngCells: lot.ngCount,
        ngItems: [],
        link: `/oqc/phieu/${lot.id}`,
        phase2: !!p2,
        src: { kind: 'oqc', lot },
      });
    }
  }
  if (!type || type === 'IPQC') {
    for (const lot of ipqcLotsBetween(f, t)) {
      const { sku, model } = skuOfLot(lot);
      const product = productById(`ipqc-${lot.machine}-${sku}-${model}`);
      if (!product) continue;
      const p2 = PHASE2_LOTS.get(lot.id);
      const items = lot.result === 'ng' ? ipqcItems(lot).filter((it) => it.verdict === 'NG') : [];
      out.push({
        key: `ipqc-${lot.id}`,
        type: 'IPQC',
        date: lot.date,
        at: `${lot.date}T${String([8, 15, 21][lot.shift - 1]).padStart(2, '0')}:00`,
        product,
        code: p2?.sheetCode ?? `${lot.machine}-${lot.date.slice(2).replace(/-/g, '')}-${lot.seq}`,
        lotNo: `${model} · ${lot.date.slice(5)}`,
        group: MACHINE_NAMES[lot.machine],
        shift: `Ca ${lot.shift}`,
        status: 'done',
        ng: lot.result === 'ng',
        ngCells: lot.result === 'ng' ? Math.max(1, items.length) : 0,
        ngItems: items.map((it) => `#${it.stt} ${it.name}`),
        link: `/ipqc/phieu/${lot.id}`,
        phase2: !!p2,
        src: { kind: 'ipqc', lot },
      });
    }
  }
  for (const s of sheets) {
    if (s.status === 'approved') continue;
    const product = productForSheet(s);
    if (type && product.type !== type) continue;
    const date = (s.completedAt ?? s.createdAt).slice(0, 10);
    if (date < f || date > t) continue;
    const v = sheetVerdicts(product, s);
    const ngCells = product.items.reduce((n, it) => n + (s.values[it.key] ?? []).filter((x) => judgeValue(it, x) === 'ng').length, 0);
    out.push({
      key: `p2-${s.id}`,
      type: product.type,
      date,
      at: s.completedAt ?? s.createdAt,
      product,
      code: s.code,
      lotNo: s.lotNo,
      group: product.type === 'OQC' ? 'CWT-CQMS' : product.type === 'IPQC' ? product.partnerName : product.partnerCode,
      shift: null,
      status: s.status === 'waiting' ? 'waiting' : s.status === 'measuring' ? 'measuring' : 'done',
      ng: v.ngItems.length > 0,
      ngCells,
      ngItems: v.ngItems.map((it) => `#${it.no} ${it.name}`),
      link: `/p2/sheets/${s.id}`,
      phase2: true,
      src: { kind: 'p2', sheet: s },
    });
  }
  return out;
}

// ─── Tỉ lệ NG ────────────────────────────────────────────────────────────────

export function ngStat(rs: DashRecord[]) {
  const done = rs.filter((r) => r.status === 'done');
  const ng = done.filter((r) => r.ng).length;
  return { total: done.length, ng, rate: done.length ? (ng / done.length) * 100 : null };
}

/** % NG mục tiêu = 100 − % OK mục tiêu của Phase 1. Xem mọi loại → mục tiêu chặt nhất khác 0. */
export function ngTarget(type: InspType | ''): number {
  const t = { IQC: 100 - targets.iqcOkTarget, OQC: 100 - targets.oqcOkTarget, IPQC: 100 - targets.ipqcTarget };
  if (type) return Number(t[type].toFixed(2));
  return Number(Math.max(t.IQC, t.IPQC, t.OQC).toFixed(2));
}

export function ngSeries(rs: DashRecord[], p: Period) {
  const days = p.to.diff(p.from, 'day') + 1;
  const weekly = days > 62;
  const points: { from: Dayjs; to: Dayjs; total: number; ng: number; rate: number | null }[] = [];
  for (let d = p.from; !d.isAfter(p.to, 'day'); d = d.add(weekly ? 7 : 1, 'day')) {
    const end = weekly ? (d.add(6, 'day').isAfter(p.to) ? p.to : d.add(6, 'day')) : d;
    const inside = rs.filter((r) => r.status === 'done' && r.date >= iso(d) && r.date <= iso(end));
    const ng = inside.filter((r) => r.ng).length;
    points.push({ from: d, to: end, total: inside.length, ng, rate: inside.length ? (ng / inside.length) * 100 : null });
  }
  return { weekly, points };
}

export function breakdown(rs: DashRecord[], keyOf: (r: DashRecord) => string | null) {
  const map = new Map<string, { total: number; ng: number }>();
  for (const r of rs) {
    if (r.status !== 'done') continue;
    const k = keyOf(r);
    if (!k) continue;
    const e = map.get(k) ?? { total: 0, ng: 0 };
    e.total++;
    if (r.ng) e.ng++;
    map.set(k, e);
  }
  return [...map.entries()].map(([key, v]) => ({ key, ...v, rate: v.total ? (v.ng / v.total) * 100 : 0 }));
}

// ─── Theo hạng mục: Cpk, NG, cảnh báo SPC, nguồn số ──────────────────────────

export interface ItemRow {
  product: P2Product;
  item: P2Item;
  groups: Subgroup[];
  n: number;
  cpk: number | null;
  ngCells: number;
}

export type CpkRating = 'excellent' | 'capable' | 'improve' | 'incapable';
export const cpkRating = (c: number | null): CpkRating | null =>
  c == null ? null : c >= 1.67 ? 'excellent' : c >= 1.33 ? 'capable' : c >= 1 ? 'improve' : 'incapable';

/** Nhóm con (lô) theo hạng mục đo trong khoảng ngày. */
export function itemRowsOf(records: DashRecord[]): ItemRow[] {
  const rows = new Map<string, ItemRow>();
  const push = (product: P2Product, item: P2Item, g: Subgroup) => {
    const k = `${product.id}|${item.key}`;
    const row = rows.get(k) ?? { product, item, groups: [], n: 0, cpk: null, ngCells: 0 };
    row.groups.push(g);
    rows.set(k, row);
  };
  for (const r of records) {
    const src = r.src;
    if (src.kind === 'iqc') {
      for (const m of lotMeasures(src.lot)) {
        const item = r.product.items.find((it) => it.no === m.dim.code && it.kind === 'measure');
        if (item && m.samples.length) push(r.product, item, { key: r.key, label: r.lotNo, date: r.date, values: m.samples.map((x) => x.value), source: 'p1', link: r.link });
      }
    } else if (src.kind === 'oqc') {
      const prod = OQC_PRODUCTS.find((x) => x.id === src.lot.productId);
      for (const oi of prod?.items ?? []) {
        if (!oi.dim) continue;
        const item = r.product.items.find((it) => it.key === String(oi.seq));
        const vals = dimSamples(src.lot, oi);
        if (item && vals.length) push(r.product, item, { key: r.key, label: r.lotNo, date: r.date, values: vals, source: 'p1', link: r.link });
      }
    } else if (src.kind === 'ipqc') {
      for (const it of ipqcItems(src.lot)) {
        if (it.type !== 'dim' || !it.readings.length) continue;
        const item = r.product.items.find((x) => x.key === String(it.ordinal));
        if (item) push(r.product, item, { key: r.key, label: r.lotNo, date: r.date, values: it.readings, source: 'p1', link: r.link });
      }
    } else {
      for (const item of r.product.items) {
        if (item.kind !== 'measure') continue;
        const vals = numbersOf(src.sheet.values[item.key]);
        if (vals.length) push(r.product, item, { key: r.key, label: src.sheet.code, date: r.date, values: vals, source: 'p2', link: r.link });
      }
    }
  }
  for (const row of rows.values()) {
    row.groups.sort((a, b) => a.date.localeCompare(b.date));
    const all = row.groups.flatMap((g) => g.values);
    row.n = all.length;
    row.cpk = statsOf(all, row.item.lsl, row.item.usl)?.cpk ?? null;
    row.ngCells = all.filter((v) => judgeValue(row.item, v) === 'ng').length;
  }
  return [...rows.values()];
}

export type TrendRule = 'trend6' | 'beyondControl' | 'runOneSide8';
export const RULE_LABEL: Record<TrendRule, [string, string]> = {
  trend6: ['6 lô tăng / giảm liên tục', '6 ロット連続上昇 / 下降'],
  beyondControl: ['Ngoài giới hạn kiểm soát', '管理限界外'],
  runOneSide8: ['8 lô liên tiếp cùng một phía', '8 ロット連続片側'],
};
const RULE_WEIGHT: Record<TrendRule, number> = { trend6: 3, beyondControl: 2, runOneSide8: 1 };

export interface SpcAlert {
  row: ItemRow;
  rule: TrendRule;
  lots: string[];
  lastAt: string;
  score: number;
}

/** Quy tắc của c-QMS trên trung bình từng lô (giới hạn X̄-S); chỉ giữ vi phạm kết thúc trong `recentDays` ngày gần nhất. */
export function scanAlerts(rows: ItemRow[], today: Dayjs, recentDays = 7): SpcAlert[] {
  const recentFrom = iso(today.subtract(recentDays - 1, 'day'));
  const out: SpcAlert[] = [];
  for (const row of rows) {
    const gs = row.groups.filter((g) => g.values.length >= 2);
    if (gs.length < 8) continue;
    const cl = controlLimits(gs, 'xs');
    const m = cl.means;
    const found: { rule: TrendRule; start: number; end: number }[] = [];
    m.forEach((v, i) => {
      if (v > cl.ucl || v < cl.lcl) found.push({ rule: 'beyondControl', start: i, end: i });
      if (i >= 7) {
        const w = m.slice(i - 7, i + 1);
        if (w.every((x) => x > cl.xbb) || w.every((x) => x < cl.xbb)) found.push({ rule: 'runOneSide8', start: i - 7, end: i });
      }
      if (i >= 5) {
        const w = m.slice(i - 5, i + 1);
        const up = w.every((x, k) => k === 0 || x > w[k - 1]);
        const down = w.every((x, k) => k === 0 || x < w[k - 1]);
        if (up || down) found.push({ rule: 'trend6', start: i - 5, end: i });
      }
    });
    const recent = found.filter((f) => gs[f.end].date >= recentFrom);
    if (!recent.length) continue;
    const top = recent.reduce((a, b) => (RULE_WEIGHT[b.rule] > RULE_WEIGHT[a.rule] ? b : a));
    const span = recent.reduce((n, f) => n + f.end - f.start + 1, 0);
    out.push({
      row,
      rule: top.rule,
      lots: [...new Set(recent.flatMap((f) => gs.slice(f.start, f.end + 1).map((g) => g.label)))],
      lastAt: recent.reduce((a, f) => (gs[f.end].date > a ? gs[f.end].date : a), ''),
      score: RULE_WEIGHT[top.rule] * 5 + span,
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Ô đo theo nguồn: thiết bị / nhập tay (phiếu Phase 2) · Excel (lô Phase 1, số đi qua file Excel MeasureLink). */
export function sourceShare(records: DashRecord[], rows: ItemRow[], sheets: P2Sheet[]) {
  let device = 0;
  let manual = 0;
  const fromP2 = new Set<string>();
  for (const r of records) {
    const sheet = r.src.kind === 'p2' ? r.src.sheet : r.phase2 ? sheets.find((x) => x.phase1LotId === Number(r.key.split('-')[1])) : undefined;
    if (!sheet) continue;
    fromP2.add(r.key);
    for (const list of Object.values(sheet.sources)) for (const src of list) {
      if (src === 'device') device++;
      else if (src === 'manual') manual++;
    }
  }
  const excel = rows.reduce((n, row) => n + row.groups.filter((g) => !fromP2.has(g.key)).reduce((a, g) => a + g.values.length, 0), 0);
  const total = device + manual + excel;
  return { device, manual, excel, autoPct: total ? (device / total) * 100 : null };
}

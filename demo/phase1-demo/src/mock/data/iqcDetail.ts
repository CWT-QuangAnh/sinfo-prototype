// ─── Dữ liệu mẫu — chi tiết phiếu IQC (ma trận đo, SPC, đánh giá ban đầu) ─────
//
// Mọi giá trị đo của 1 phiếu sinh tiền định từ id phiếu (`lotMeasures`), nên phiếu chi tiết, SPC,
// xu hướng, "Đo mới nhất" và file xuất luôn ra cùng con số. Phiếu △ / NG chứa đúng số vị trí △ / ✕
// như Wall đếm (warnCount / ngCount trong lots.ts); vị trí bị đánh dấu bắt đầu từ đúng vị trí mà thẻ
// Wall (`iqcLotCard`) hiển thị.

import dayjs from 'dayjs';
import { IQC_COMPONENTS, supplierById, type Dim, type IqcComponent } from './master';
import { PHASE2_LOTS, iqcLotsOf, samplesOf, type IqcLot, type LotResult } from './lots';
import { currentMonth, hash, isKnownMonth, judge, monthBase, pick, round, today, worst } from './seed';

export const compById = (id: number): IqcComponent | undefined => IQC_COMPONENTS.find((c) => c.id === id);

export const SYMBOL: Record<LotResult, string> = { ok: '○', warn: '△', ng: '✕' };

// ─── Tra phiếu theo id / theo khoảng ngày ────────────────────────────────────

/** id phiếu = monthBase(tháng) + thứ tự → suy ra tháng "YYYY-MM". */
export function monthOfLotId(id: number): string {
  const k = Math.floor(id / 100_000);
  const y = Math.floor((k - 1) / 12);
  const m = k - y * 12;
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function findIqcLot(id: number): IqcLot | undefined {
  if (!Number.isFinite(id) || id <= 0) return undefined;
  const month = monthOfLotId(id);
  if (!isKnownMonth(month)) return undefined;
  const lots = iqcLotsOf(month);
  // Danh sách mới nhất trước: thứ tự seq → vị trí (length − seq).
  const lot = lots[lots.length - (id - monthBase(month))];
  // Lô từ Phase 2 (dải 90000+) nằm đầu danh sách → không suy được vị trí từ seq.
  return lot?.id === id ? lot : lots.find((l) => l.id === id);
}

const prevMonth = (m: string) => dayjs(`${m}-01`).subtract(1, 'month').format('YYYY-MM');

/**
 * Duyệt phiếu mới nhất trước trong [from, to] (ISO, có thể bỏ trống). Bỏ trống `from` → lùi tối đa
 * `openSpan` tháng tính từ tháng của `to` (mặc định tháng hiện tại).
 */
export function* lotsBetween(from?: string, to?: string, openSpan = 12): Generator<IqcLot> {
  const cur = currentMonth();
  let m = to ? to.slice(0, 7) : cur;
  if (m > cur) m = cur;
  const stop = from ? from.slice(0, 7) : dayjs(`${m}-01`).subtract(openSpan - 1, 'month').format('YYYY-MM');
  for (; m >= stop; m = prevMonth(m)) {
    for (const lot of iqcLotsOf(m)) {
      if (to && lot.date > to) continue;
      if (from && lot.date < from) continue;
      yield lot;
    }
  }
}

/** `limit` phiếu mới nhất của 1 mã linh kiện trong khoảng ngày (mới nhất trước). */
export function componentLots(componentId: number, limit: number, from?: string, to?: string): IqcLot[] {
  const out: IqcLot[] = [];
  for (const lot of lotsBetween(from, to)) {
    if (lot.componentId !== componentId) continue;
    out.push(lot);
    if (out.length >= limit) break;
  }
  return out;
}

// ─── Thông tin đầu phiếu ─────────────────────────────────────────────────────

const INSPECTORS = ['Nguyễn Thị Hoa', 'Trần Văn Nam', 'Lê Thị Thu', 'Phạm Minh Tuấn', 'Vũ Thị Lan', 'Đặng Thị Hằng'];
const APPROVERS = ['Đỗ Quang Huy', 'Hoàng Thị Mai'];
const CONFIRMERS = ['Bùi Văn Thắng', 'Ngô Thị Phương'];

export interface LotHeader {
  reportNo: string;
  /** Số lô của phiếu: 1 số (CAV) hoặc 2–3 số (LOTNO). */
  lotNos: string[];
  /** Nhãn gộp các số lô (cột "lotNo" của danh sách). */
  lotLabel: string;
  inspector: string;
  empCode: string;
  approver: string;
  confirmer: string;
  rev: string;
  lotQuantity: number;
  arrivalDate: string;
  sourceFilePath: string;
}

export function lotHeader(lot: IqcLot): LotHeader {
  const p2 = PHASE2_LOTS.get(lot.id);
  if (p2) {
    return {
      reportNo: p2.sheetCode,
      lotNos: [p2.lotNo],
      lotLabel: p2.lotNo,
      inspector: p2.inspector,
      empCode: '',
      approver: p2.approver,
      confirmer: p2.approver,
      rev: 'A',
      lotQuantity: p2.qty,
      arrivalDate: lot.date,
      sourceFilePath: `CWT-CQMS · ${p2.sheetCode}`,
    };
  }
  const comp = compById(lot.componentId)!;
  const ymd = dayjs(lot.date).format('YYMMDD');
  const seq = String(lot.seq).padStart(4, '0');
  const lotNos =
    comp.type === 'LOTNO'
      ? Array.from({ length: 2 + (hash(`nlot|${lot.id}`) % 2) }, (_, i) => `LT${ymd}-${seq}${'ABC'[i]}`)
      : [`LT${ymd}-${seq}`];
  const inspIdx = hash(`insp|${lot.id}`) % INSPECTORS.length;
  const reportNo = `IQC-${ymd}-${seq}`;
  return {
    reportNo,
    lotNos,
    lotLabel: lotNos.join(','),
    inspector: INSPECTORS[inspIdx],
    empCode: `QC${String(101 + inspIdx).padStart(4, '0')}`,
    approver: pick(APPROVERS, `appr|${lot.id}`),
    confirmer: pick(CONFIRMERS, `conf|${lot.id}`),
    rev: 'ABCD'[hash(`rev|${comp.code}`) % 4],
    lotQuantity: (2 + (hash(`qty|${lot.id}`) % 38)) * 500,
    arrivalDate: dayjs(lot.date).subtract(hash(`arr|${lot.id}`) % 3, 'day').format('YYYY-MM-DD'),
    sourceFilePath: `\\\\fileserver\\QC\\IQC\\${lot.date.slice(0, 4)}\\${lot.date.slice(5, 7)}\\${reportNo}.xlsx`,
  };
}

// ─── Giá trị đo ──────────────────────────────────────────────────────────────

export interface Sample {
  /** Số Cav (CAV) — 0 ở chế độ LOTNO. */
  cavityNo: number;
  measureSeq: number;
  /** Số lô của mẫu (LOTNO); null ở chế độ CAV. */
  lotNo: string | null;
  value: number;
  verdict: LotResult;
}

export interface DimMeasure {
  dim: Dim;
  samples: Sample[];
  verdict: LotResult;
}

/** Cav thực đo (bỏ Cav thiếu). */
export const measuredCavs = (comp: IqcComponent): number[] => comp.cavIds.filter((c) => !comp.missingCavs.includes(c));

/** Ô mẫu của phiếu: CAV → mỗi Cav 1–4 mẫu (tổng ≥ 7); LOTNO → mỗi số lô 3 mẫu, STT chạy liên tục. */
function slotsOf(comp: IqcComponent, header: LotHeader) {
  if (comp.type === 'LOTNO') {
    return header.lotNos.flatMap((lotNo, li) =>
      [1, 2, 3].map((s) => ({ cavityNo: 0, measureSeq: li * 3 + s, lotNo })),
    );
  }
  const perCav = Math.max(1, Math.ceil(8 / comp.cavCount));
  return measuredCavs(comp).flatMap((cavityNo) =>
    Array.from({ length: perCav }, (_, s) => ({ cavityNo, measureSeq: s + 1, lotNo: null as string | null })),
  );
}

const measureCache = new Map<number, DimMeasure[]>();

/** Ma trận đo của 1 phiếu, theo vị trí. Tiền định theo id phiếu. */
export function lotMeasures(lot: IqcLot): DimMeasure[] {
  const hit = measureCache.get(lot.id);
  if (hit) return hit;
  const comp = compById(lot.componentId)!;
  const p2 = PHASE2_LOTS.get(lot.id);
  if (p2) {
    const out = comp.dims.map((dim): DimMeasure => {
      // CAV của mẫu k (phiếu CWT-CQMS ghi CAV từng dòng mẫu); giữ đúng chỉ số mẫu khi bỏ ô không phải số.
      const samples = (p2.values[dim.code] ?? []).flatMap((value, k) =>
        typeof value === 'number'
          ? [{ cavityNo: p2.cavs?.[k] ?? 0, measureSeq: k + 1, lotNo: p2.lotNo, value, verdict: judge(value, dim.lsl, dim.usl) }]
          : [],
      );
      return { dim, samples, verdict: samples.length ? worst(samples.map((s) => s.verdict)) : 'ok' };
    });
    measureCache.set(lot.id, out);
    return out;
  }
  const slots = slotsOf(comp, lotHeader(lot));
  const len = comp.dims.length;
  const nFlag = lot.result === 'ng' ? lot.ngCount : lot.result === 'warn' ? lot.warnCount : 0;
  // Bắt đầu từ vị trí thẻ Wall đang hiện → thẻ Wall và phiếu chi tiết cùng chỉ ra 1 vị trí.
  const start = hash(`card|${lot.id}`) % len;
  const out = comp.dims.map((dim, i): DimMeasure => {
    const flag: LotResult = (i - start + len) % len < nFlag ? lot.result : 'ok';
    const values = samplesOf(`iqc|${lot.id}`, dim, slots.length, flag);
    const samples = slots.map((s, k) => ({ ...s, value: values[k], verdict: judge(values[k], dim.lsl, dim.usl) }));
    return { dim, samples, verdict: worst(samples.map((s) => s.verdict)) };
  });
  measureCache.set(lot.id, out);
  return out;
}

// ─── Thống kê SPC ────────────────────────────────────────────────────────────

export interface Stats {
  n: number;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  cp: number | null;
  cpk: number | null;
  histogram: { lower: number; upper: number; count: number }[];
}

/** Trung bình, độ lệch chuẩn mẫu, Cp / Cpk và histogram (khoảng phủ cả LSL–USL). */
export function spcStats(values: number[], lsl: number, usl: number): Stats {
  const n = values.length;
  if (n === 0) return { n: 0, mean: 0, stdDev: 0, min: 0, max: 0, cp: null, cpk: null, histogram: [] };
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const cp = sd > 0 ? (usl - lsl) / (6 * sd) : null;
  const cpk = sd > 0 ? Math.min(usl - mean, mean - lsl) / (3 * sd) : null;
  const k = Math.min(12, Math.max(5, Math.ceil(Math.log2(n)) + 1));
  const lo = Math.min(min, lsl);
  const hi = Math.max(max, usl);
  const w = (hi - lo) / k || 1;
  const histogram = Array.from({ length: k }, (_, i) => ({ lower: round(lo + i * w, 4), upper: round(lo + (i + 1) * w, 4), count: 0 }));
  values.forEach((v) => histogram[Math.min(k - 1, Math.floor((v - lo) / w))].count++);
  return {
    n,
    mean: round(mean, 4),
    stdDev: round(sd, 5),
    min,
    max,
    cp: cp == null ? null : round(cp, 3),
    cpk: cpk == null ? null : round(cpk, 3),
    histogram,
  };
}

// ─── Đánh giá ban đầu (12 hồ sơ) ─────────────────────────────────────────────

export interface EvalRecord {
  id: number;
  comp: IqcComponent;
  date: string;
  /** Kết quả chủ đích của hồ sơ — 2 hồ sơ △, 1 hồ sơ NG. */
  flag: LotResult;
  inspector: string;
  approver: string;
  classification: string;
  productionMethod: string;
}

const CLASSIFICATIONS = ['Linh kiện mới', 'Khuôn mới', 'Thay đổi thiết kế', 'Đổi nhà cung cấp'];
const METHODS = ['Ép nhựa', 'Dập', 'Tiện CNC', 'Đúc áp lực'];

/** Mới nhất trước (id 1 = mới nhất). */
export const INITIAL_EVALS: EvalRecord[] = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  comp: IQC_COMPONENTS[(i * 5) % IQC_COMPONENTS.length],
  date: today().subtract(6 + i * 17, 'day').format('YYYY-MM-DD'),
  flag: i === 2 || i === 7 ? 'warn' : i === 5 ? 'ng' : 'ok',
  inspector: pick(INSPECTORS, `ev-insp|${i}`),
  approver: pick(APPROVERS, `ev-appr|${i}`),
  classification: pick(CLASSIFICATIONS, `ev-cls|${i}`),
  productionMethod: pick(METHODS, `ev-mth|${i}`),
}));

/** Cav của đánh giá ban đầu: mọi Cav của khuôn (LOTNO → 2 mẫu đại diện). */
export const evalCavs = (comp: IqcComponent): number[] => (comp.type === 'CAV' ? comp.cavIds : [1, 2]);

export const supplierOf = (comp: IqcComponent) => supplierById(comp.supplierId);

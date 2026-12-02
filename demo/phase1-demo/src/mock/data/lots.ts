// ─── Dữ liệu mẫu — phiếu IQC / OQC / IPQC theo tháng ─────────────────────────
//
// Mỗi ngày làm việc (tới hôm nay) sinh 1 số phiếu; mỗi phiếu có kết quả OK / △ / NG tiền định.
// Mọi màn (Wall, danh sách, kế hoạch đo) đếm từ cùng bộ phiếu này nên số liệu khớp nhau.
// Giá trị đo chi tiết của phiếu sinh khi cần (`samplesOf`).

import { IPQC_MACHINES, IQC_COMPONENTS, OQC_PRODUCTS, type Dim, type IpqcMachineId } from './master';
import { dayFraction, hash, isKnownMonth, judge, monthBase, noise, pastWorkDays, round } from './seed';

export type LotResult = 'ok' | 'warn' | 'ng';

export interface IqcLot {
  id: number;
  seq: number;
  componentId: number;
  date: string;
  result: LotResult;
  /** Số vị trí △ / ✕ của phiếu. */
  warnCount: number;
  ngCount: number;
}

export interface OqcLot {
  id: number;
  seq: number;
  productId: number;
  line: string;
  date: string;
  result: LotResult;
  warnCount: number;
  ngCount: number;
}

export interface IpqcLot {
  id: number;
  seq: number;
  machine: IpqcMachineId;
  date: string;
  shift: 1 | 2 | 3;
  result: LotResult;
  warnCount: number;
}

/** Kết quả theo ngưỡng ‰ (phần nghìn) từ seed. */
function resultOf(seed: string, ngPm: number, warnPm: number): LotResult {
  const v = hash(seed) % 1000;
  return v < ngPm ? 'ng' : v < ngPm + warnPm ? 'warn' : 'ok';
}

const cache = new Map<string, unknown>();
function memo<T>(key: string, build: () => T): T {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key) as T;
}

// ─── Lô do Phase 2 đẩy sang (phiếu Manager duyệt xong) ────────────────────────
// Bản demo: phiếu đo ở Phase 2 thành một lô của tháng hiện tại, đứng đầu danh sách; số đo / người đo / số lô
// lấy từ phiếu Phase 2 thay cho số sinh tự động (iqcDetail / oqcDetail / ipqcDetail đọc PHASE2_LOTS).

export type Phase2Value = number | 'OK' | 'NG' | null;

export interface Phase2LotItem {
  key: string;
  no: string;
  name: string;
  spec: string;
  tool: string;
  kind: 'measure' | 'confirm';
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  unit: string;
}

export interface Phase2LotData {
  sheetId: number;
  sheetCode: string;
  lotNo: string;
  qty: number;
  inspector: string;
  approver: string;
  /** Số đo theo `no` hạng mục (vị trí bản vẽ / seq). */
  values: Record<string, Phase2Value[]>;
  items: Phase2LotItem[];
  /** CAV của từng mẫu (mã có khuôn). */
  cavs?: (number | null)[];
  /** CAV không có mẫu + lý do người đo khai (→ màn "Mã thiếu CAV"). */
  cavMissing?: { cavs: number[]; stopped: boolean; reason: string } | null;
  sku?: string;
  model?: string;
}

export const PHASE2_LOTS = new Map<number, Phase2LotData>();
const extras = { iqc: [] as IqcLot[], oqc: [] as OqcLot[], ipqc: [] as IpqcLot[] };

/** id lô mới cho tháng: dải 90000+ (không trùng lô sinh tự động). */
export function nextPhase2LotId(month: string): number {
  const used = [...extras.iqc, ...extras.oqc, ...extras.ipqc].filter((l) => l.id >= monthBase(month) && l.id < monthBase(month) + 100_000).length;
  return monthBase(month) + 90_000 + used + 1;
}

export function addPhase2Lot(kind: 'iqc', lot: IqcLot, data: Phase2LotData): void;
export function addPhase2Lot(kind: 'oqc', lot: OqcLot, data: Phase2LotData): void;
export function addPhase2Lot(kind: 'ipqc', lot: IpqcLot, data: Phase2LotData): void;
export function addPhase2Lot(kind: 'iqc' | 'oqc' | 'ipqc', lot: IqcLot | OqcLot | IpqcLot, data: Phase2LotData) {
  (extras[kind] as (IqcLot | OqcLot | IpqcLot)[]).unshift(lot);
  PHASE2_LOTS.set(lot.id, data);
}

const withExtras = <T extends { date: string }>(list: T[], month: string, base: T[]): T[] => {
  const mine = list.filter((l) => l.date.startsWith(month));
  return mine.length ? [...mine, ...base] : base;
};

/** IQC ~50 lô / ngày · NG ≈ 0.8% · △ ≈ 2%. Mới nhất trước. */
export const iqcLotsOf = (month: string): IqcLot[] => withExtras(extras.iqc, month, genIqcLots(month));

const genIqcLots = (month: string): IqcLot[] =>
  memo(`iqc|${month}`, () => {
    if (!isKnownMonth(month)) return [];
    const out: IqcLot[] = [];
    pastWorkDays(month).forEach((date) => {
      const n = Math.round((47 + (hash(`n|iqc|${date}`) % 8)) * dayFraction(date));
      for (let k = 0; k < n; k++) {
        const seq = out.length + 1;
        const result = resultOf(`${seq}|iqc|${month}`, 8, 20);
        out.push({
          id: monthBase(month) + seq,
          seq,
          componentId: IQC_COMPONENTS[hash(`${seq}|comp|${month}`) % IQC_COMPONENTS.length].id,
          date,
          result,
          warnCount: result === 'warn' ? 1 + (hash(`${seq}|w|${month}`) % 3) : 0,
          ngCount: result === 'ng' ? 1 + (hash(`${seq}|ng|${month}`) % 2) : 0,
        });
      }
    });
    return out.reverse();
  });

/** OQC ~22 lô / ngày (1 mã / 1 line / ngày) · NG rất hiếm · △ ≈ 0.8%. */
export const oqcLotsOf = (month: string): OqcLot[] => withExtras(extras.oqc, month, genOqcLots(month));

const genOqcLots = (month: string): OqcLot[] =>
  memo(`oqc|${month}`, () => {
    if (!isKnownMonth(month)) return [];
    const out: OqcLot[] = [];
    pastWorkDays(month).forEach((date) => {
      const n = Math.round((20 + (hash(`n|oqc|${date}`) % 5)) * dayFraction(date));
      for (let k = 0; k < n; k++) {
        const seq = out.length + 1;
        const result = resultOf(`${seq}|oqc|${month}`, 1, 8);
        out.push({
          id: monthBase(month) + seq,
          seq,
          productId: OQC_PRODUCTS[hash(`${seq}|prod|${month}`) % OQC_PRODUCTS.length].id,
          line: `L${(k % 3) + 1}`,
          date,
          result,
          warnCount: result === 'warn' ? 1 + (hash(`${seq}|w|oqc|${month}`) % 2) : 0,
          ngCount: result === 'ng' ? 1 : 0,
        });
      }
    });
    return out.reverse();
  });

/** IPQC theo máy, chia 3 ca. */
export const ipqcLotsOf = (month: string): IpqcLot[] => withExtras(extras.ipqc, month, genIpqcLots(month));

const genIpqcLots = (month: string): IpqcLot[] =>
  memo(`ipqc|${month}`, () => {
    if (!isKnownMonth(month)) return [];
    const out: IpqcLot[] = [];
    pastWorkDays(month).forEach((date) => {
      IPQC_MACHINES.forEach((m) => {
        const n = Math.round((m.perDay + (hash(`n|${m.id}|${date}`) % 3) - 1) * dayFraction(date));
        for (let k = 0; k < n; k++) {
          const seq = out.length + 1;
          const result = resultOf(`${seq}|ipqc|${month}`, m.ngPm, m.warnPm);
          out.push({
            id: monthBase(month) + seq,
            seq,
            machine: m.id,
            date,
            shift: ((k % 3) + 1) as 1 | 2 | 3,
            result,
            warnCount: result === 'warn' ? 1 + (hash(`${seq}|w|ipqc|${month}`) % 2) : 0,
          });
        }
      });
    });
    return out.reverse();
  });

/**
 * Giá trị đo của 1 vị trí trong 1 phiếu: gần chuẩn quanh danh nghĩa; phiếu △ / NG có 1 giá trị
 * đặt vào vùng sát giới hạn / ngoài giới hạn.
 */
export function samplesOf(seed: string, dim: Dim, n: number, flag: LotResult = 'ok'): number[] {
  // Số lẻ như dụng cụ đo thật: 3 chữ số cho dung sai < 1, 1 chữ số cho dung sai ≥ 1 (mô-men, điện trở…).
  // Tâm / nửa dung sai theo giới hạn (dung sai lệch như +0.15/−0.1 vẫn sinh quanh giữa vùng cho phép).
  const center = (dim.lsl + dim.usl) / 2;
  const half = (dim.usl - dim.lsl) / 2;
  const d = half >= 1 ? 1 : half < 0.005 ? 5 : 3;
  const vals = Array.from({ length: n }, (_, k) => round(center + noise(`${k}|${seed}|${dim.id}`) * 1.33 * half, d));
  if (flag !== 'ok') {
    const at = hash(`at|${seed}|${dim.id}`) % n;
    const sign = hash(`sg|${seed}|${dim.id}`) % 2 ? 1 : -1;
    vals[at] = round(center + sign * half * (flag === 'ng' ? 1.15 : 0.9), d);
  }
  return vals;
}

export const statusOfValues = (vals: number[], dim: Dim): LotResult => {
  const js = vals.map((v) => judge(v, dim.lsl, dim.usl));
  return js.includes('ng') ? 'ng' : js.includes('warn') ? 'warn' : 'ok';
};

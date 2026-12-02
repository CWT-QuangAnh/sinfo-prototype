// ─── Phase 2 — khuôn & CAV: tuổi thọ khuôn tự cộng dồn khi phiếu IQC được duyệt ──
//
// Dashboard (Phase 1) chỉ ĐỌC số "Tổng số pcs đã nhận" nhà máy gõ tay trong sổ khuôn Excel. Ở CWT-CQMS, mỗi phiếu IQC
// Manager duyệt xong cộng lô vào khuôn: shot của lô = SL lô ÷ số CAV đang chạy (CAV bít / ngừng không ra sản phẩm,
// nên khuôn mòn nhanh hơn so với công thức PCS = shot × tổng CAV). Tỉ lệ = shot đã dùng ÷ shot tối đa.
// Màn Tuổi thọ khuôn / Wall của Dashboard đọc thẳng store này cho khuôn của mã thật.

import { create } from 'zustand';
import { MOLD_SEED, moldStatusOf, type MoldSeed } from './data/moldSeed';
import type { P2Product, P2Sheet } from './types';

export interface MoldUse {
  sheetId: number;
  sheetCode: string;
  lotNo: string;
  qty: number;
  /** Số CAV đang chạy khi tính lô này. */
  activeCavs: number;
  shots: number;
  ratioBefore: number;
  ratioAfter: number;
  by: string;
  at: string;
}

export interface Mold extends MoldSeed {
  /** CAV đang bít / ngừng sản xuất (không ra sản phẩm). */
  stoppedCavs: number[];
  log: MoldUse[];
}

export const moldRatio = (m: Pick<Mold, 'usedShots' | 'shotsCap'>) => (m.shotsCap > 0 ? m.usedShots / m.shotsCap : 0);
export const moldStatus = (m: Pick<Mold, 'usedShots' | 'shotsCap'>) => moldStatusOf(moldRatio(m));
export const pcsCapOf = (m: Pick<Mold, 'shotsCap' | 'cavs'>) => m.shotsCap * m.cavs.length;
/** PCS tương đương đã dùng (shot × tổng CAV) — đơn vị cột "Shot hiện tại" của Dashboard. */
export const pcsUsedOf = (m: Pick<Mold, 'usedShots' | 'cavs'>) => Math.round(m.usedShots * m.cavs.length);
export const activeCavsOf = (m: Pick<Mold, 'cavs' | 'stoppedCavs'>) => m.cavs.filter((c) => !m.stoppedCavs.includes(c));

/** Shot của một lô: mỗi shot ra 1 sản phẩm trên mỗi CAV đang chạy. */
export const shotsFor = (qty: number, activeCount: number) => Math.ceil(qty / Math.max(1, activeCount));

/** Khuôn của lô: khuôn có nhiều CAV trùng với CAV của các mẫu nhất; chưa có mẫu → khuôn đầu tiên (đang dùng). */
export function moldFor(molds: Mold[], partCode: string, sampleCavs: (number | null)[] = []): Mold | undefined {
  const mine = molds.filter((m) => m.partCode === partCode);
  if (mine.length <= 1) return mine[0];
  const used = new Set(sampleCavs.filter((c): c is number => c != null));
  return [...mine].sort((a, b) => b.cavs.filter((c) => used.has(c)).length - a.cavs.filter((c) => used.has(c)).length)[0];
}

/** Ước tính tỉ lệ sau một lô (cho màn tạo phiếu). */
export function projectRatio(m: Mold, qty: number, activeCount = activeCavsOf(m).length) {
  return (m.usedShots + shotsFor(qty, activeCount)) / m.shotsCap;
}

interface MoldState {
  molds: Mold[];
  /** Cộng một lô đã duyệt vào khuôn. `stopped` = CAV người đo khai đang ngừng; `resumed` = CAV đang ngừng nhưng có mẫu. */
  consume: (
    moldId: number,
    use: Omit<MoldUse, 'shots' | 'ratioBefore' | 'ratioAfter' | 'activeCavs'> & { stopped: number[]; resumed: number[] },
  ) => MoldUse | null;
  update: (moldId: number, patch: Partial<Pick<Mold, 'cavs' | 'stoppedCavs' | 'shotsCap' | 'usedShots'>>) => void;
}

export const useMolds = create<MoldState>((set, get) => ({
  molds: MOLD_SEED.map((s) => ({ ...s, cavs: [...s.cavs], stoppedCavs: [], log: [] })),

  consume: (moldId, { stopped, resumed, ...use }) => {
    const m = get().molds.find((x) => x.id === moldId);
    if (!m) return null;
    const stoppedCavs = [...new Set([...m.stoppedCavs.filter((c) => !resumed.includes(c)), ...stopped])].filter((c) => m.cavs.includes(c));
    const activeCavs = m.cavs.length - stoppedCavs.length;
    const shots = shotsFor(use.qty, activeCavs);
    const ratioBefore = moldRatio(m);
    const usedShots = m.usedShots + shots;
    const entry: MoldUse = { ...use, activeCavs, shots, ratioBefore, ratioAfter: usedShots / m.shotsCap };
    set((st) => ({ molds: st.molds.map((x) => (x.id === moldId ? { ...x, usedShots, stoppedCavs, log: [entry, ...x.log] } : x)) }));
    return entry;
  },

  update: (moldId, patch) => set((st) => ({ molds: st.molds.map((x) => (x.id === moldId ? { ...x, ...patch } : x)) })),
}));

export const moldsNow = () => useMolds.getState().molds;

/** Khuôn của phiếu (theo CAV của các mẫu); undefined khi mã không có khuôn / phiếu không ghi CAV. */
export function useSheetMold(product: P2Product | null, sheet: P2Sheet | null): Mold | undefined {
  const molds = useMolds((s) => s.molds);
  if (!product || !sheet || product.type !== 'IQC' || !sheet.cavs) return undefined;
  return moldFor(molds, product.code.split(' · ')[0], sheet.cavs);
}

export const pct = (r: number) => `${(r * 100).toFixed(1)}%`;

// ─── CAV của phiếu ───────────────────────────────────────────────────────────

/** Phủ CAV của một phiếu so với khuôn: CAV đã có mẫu (số mẫu), CAV đang chạy chưa có mẫu, mẫu chưa chọn CAV. */
export function cavCoverage(sheet: Pick<P2Sheet, 'cavs' | 'sampleCount'>, mold: Mold) {
  const cavs = sheet.cavs ?? [];
  const counts = new Map<number, number>();
  for (const c of cavs) if (c != null) counts.set(c, (counts.get(c) ?? 0) + 1);
  const active = activeCavsOf(mold);
  return {
    counts,
    active,
    /** CAV đang chạy nhưng không có mẫu nào. */
    missing: active.filter((c) => !counts.has(c)),
    /** Số mẫu chưa chọn CAV. */
    unassigned: Array.from({ length: sheet.sampleCount }, (_, k) => cavs[k]).filter((c) => c == null).length,
    /** CAV khuôn đang ghi "ngừng" nhưng phiếu có mẫu → CAV chạy lại. */
    resumed: mold.stoppedCavs.filter((c) => counts.has(c)),
  };
}

/** Chia CAV cho các mẫu chưa chọn: lần lượt qua các CAV đang chạy, CAV ít mẫu nhất trước. */
export function autoAssignCavs(cavs: (number | null)[], active: number[]): (number | null)[] {
  if (active.length === 0) return cavs;
  const count = new Map(active.map((c) => [c, 0]));
  for (const c of cavs) if (c != null && count.has(c)) count.set(c, count.get(c)! + 1);
  return cavs.map((c) => {
    if (c != null) return c;
    const pick = [...count.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0][0];
    count.set(pick, count.get(pick)! + 1);
    return pick;
  });
}

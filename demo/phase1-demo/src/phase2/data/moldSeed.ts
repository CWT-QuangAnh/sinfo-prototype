// ─── Khuôn của 2 mã IQC thật (SUNPLA) — dữ liệu gốc, không phụ thuộc store ───────
//
// Số CAV lấy từ file thật: cột "CAV No." của DIMENSION DATA SUNPLA (H07A13000011 → #9–#16, K17A13097020 → #5–#8;
// phiếu sản phẩm đầu K17A13097020 ghi "型品(CAV 8Pcs)" nhưng NCC chỉ đo #5–#8 → dùng 4 CAV đang chạy).
// Shot tối đa và shot đã dùng KHÔNG có file thật (sổ "THEO DÕI TUỔI THỌ KHUÔN" chưa có) → số giả lập cho demo:
// K17A13097020 để sát 100% để thấy cảnh báo khi tạo / duyệt lô.
//
// File này được cả mock Phase 1 (master.ts, wall.ts, mold.ts) lẫn Phase 2 (molds.ts) đọc → không import store.

import type { MoldStatus } from '@/api/mold/types';

export interface MoldSeed {
  id: number;
  partCode: string;
  /** Mã khuôn (sổ khuôn ghi theo mã bản vẽ). */
  moldCode: string;
  assetNo: string;
  supplierCode: string;
  model: string;
  partType: string;
  /** Số CAV khắc trên khuôn (không nhất thiết từ 1). */
  cavs: number[];
  /** Số shot tối đa (tuổi thọ). PCS tối đa = shot × số CAV. */
  shotsCap: number;
  /** Số shot đã dùng tới đầu demo. */
  usedShots: number;
  /** true = số shot giả lập (không có sổ khuôn thật). */
  simulated: boolean;
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const MOLD_SEED: MoldSeed[] = [
  {
    id: 9001,
    partCode: 'H07A13000011',
    moldCode: 'H07A13000011-M2',
    assetNo: 'SP-0711',
    supplierCode: 'SUNPLA',
    model: '50T',
    partType: 'Nhựa',
    cavs: range(9, 16),
    shotsCap: 300_000,
    usedShots: 172_500,
    simulated: true,
  },
  {
    id: 9002,
    partCode: 'K17A13097020',
    moldCode: 'K17A13097020-M2',
    assetNo: 'SP-1720',
    supplierCode: 'SUNPLA',
    model: '50T DX',
    partType: 'Nhựa',
    cavs: range(5, 8),
    shotsCap: 100_000,
    usedShots: 95_500,
    simulated: true,
  },
];

export const moldSeedsOf = (partCode: string) => MOLD_SEED.filter((m) => m.partCode === partCode);

/** Ngưỡng như backend Phase 1 (MoldParser.deriveStatus): ≤ 60% OK · > 60% WARN · ≥ 100% EXPIRED. */
export const MOLD_WARN = 0.6;
export function moldStatusOf(ratio: number | null): MoldStatus {
  if (ratio == null) return 'UNTRACKED';
  if (ratio >= 1) return 'EXPIRED';
  if (ratio > MOLD_WARN) return 'WARN';
  return 'OK';
}

/** Nhãn CAV trên màn CWT-CQMS: "CAV 9" — không dùng "#" vì "#" là số hạng mục (#1, #5…). */
export const cavLabel = (c: number) => `CAV ${c}`;

/** "CAV 9–16" (dải CAV của khuôn); "CAV 5" khi 1 CAV. */
export function cavRangeLabel(cavs: number[]): string {
  if (cavs.length === 0) return '';
  const lo = Math.min(...cavs);
  const hi = Math.max(...cavs);
  return lo === hi ? `CAV ${lo}` : `CAV ${lo}–${hi}`;
}

/** "#9 - #16" như CavSpecCatalog của backend; "#5" khi 1 CAV (dữ liệu / Dashboard, không dùng để hiển thị ở CWT-CQMS). */
export function cavRangeText(cavs: number[]): string {
  if (cavs.length === 0) return '';
  const lo = Math.min(...cavs);
  const hi = Math.max(...cavs);
  return lo === hi ? `#${lo}` : `#${lo} - #${hi}`;
}

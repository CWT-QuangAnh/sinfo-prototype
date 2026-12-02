// Shared mold formatters.
import type { MoldRow, MoldStatus } from '@/api/mold/types';

export const DASH = '—';

/** Usage ratio as a percentage string, e.g. 0.984 → "98%". Null (untracked) → DASH. */
export function formatRatio(percent: number | null): string {
  if (percent == null) return DASH;
  return `${Math.round(percent * 100)}%`;
}

/** Tổng CAV: the count, with the rand-CAV range hint in parens when present. */
export function formatCav(r: MoldRow): string {
  if (r.cavCount == null) return r.randCavText ?? DASH;
  return r.randCavText ? `${r.cavCount} (${r.randCavText})` : String(r.cavCount);
}

/** Còn = targetShots − currentShots (PCS terms, despite the "Shot" label). Null inputs → DASH. */
export function formatRemaining(r: MoldRow): string {
  if (r.targetShots == null || r.currentShots == null) return DASH;
  const remaining = r.targetShots - r.currentShots;
  const abs = Math.abs(remaining).toLocaleString('en-US');
  return remaining < 0 ? `-${abs}` : abs;
}

/** Format a raw shot/PCS number with comma separators, or DASH if null. */
export function formatShots(n: number | null): string {
  if (n == null) return DASH;
  return n.toLocaleString('en-US');
}

export const STATUS_CHIP_CLASS: Record<MoldStatus, string> = {
  OK: 'chip chip-green',
  WARN: 'chip chip-yellow',
  EXPIRED: 'chip chip-red',
  UNTRACKED: 'chip',
};

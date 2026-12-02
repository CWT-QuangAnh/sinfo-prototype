import { DimensionBlock } from './types';
import { evaluateValue, ValueVerdict } from '@/components/common/specVerdict';

/** SPC side selection for positions whose samples are recorded as a min/max pair. */
export type Side = 'min' | 'max';

/** A measurement cell recorded as "number/number" (a min/max pair) — e.g. "6.04/6.08" or "6,04/6,08". */
export const PAIR_RE = /^\s*[-+]?\d+(?:[.,]\d+)?\s*\/\s*[-+]?\d+(?:[.,]\d+)?\s*$/;

/** True when the block has at least one scalar sample — chartable as-is today. */
export const isNumericBlock = (b: DimensionBlock): boolean =>
  b.cavities.some((c) => c.value !== null);

/**
 * True when the block records min/max pairs (text samples matching PAIR_RE) and has a tolerance window.
 * Without a spec window there is no capability to chart, so such a block is not offered as a pair.
 */
export const isPairBlock = (b: DimensionBlock): boolean =>
  b.toleranceMin !== null &&
  b.toleranceMax !== null &&
  b.cavities.some((c) => c.value === null && c.valueText !== null && PAIR_RE.test(c.valueText));

/**
 * Every numeric reading a sample contributes to grading: the scalar itself, or BOTH ends of a min/max
 * pair. Mirrors backend `PairValues.gradableValues`.
 */
export const readings = (value: number | null, valueText: string | null): number[] => {
  if (value != null) return [value];
  if (valueText == null || !PAIR_RE.test(valueText)) return [];
  return valueText.split('/').map((p) => Number(p.trim().replace(',', '.')));
};

/** Slack mirroring specVerdict.ts, so a reading sitting exactly on a limit is not pushed out by float error. */
const EPS = 1e-9;

/**
 * Phán định của một ĐIỂM ĐO. Ô ghi dạng "min/max" là một điểm đo hai phương và được chấm theo luật
 * riêng: KHÔNG có △ — trong khoảng [GHD, GHT] là OK, một trong hai số ra ngoài khoảng đó là NG. Điểm
 * đo dạng số đơn vẫn theo chuẩn 80% dung sai (`evaluateValue`).
 *
 * Returns null when nothing can be judged (visual OK/NG text, no spec window) — the caller must not
 * paint such a cell as a pass. Mirrors backend `SpecVerdictEvaluator.evaluateSample`.
 */
export const evaluateSample = (
  value: number | null,
  valueText: string | null,
  toleranceMin: number | null,
  toleranceMax: number | null,
): ValueVerdict | null => {
  if (value != null) return evaluateValue(value, toleranceMin, toleranceMax);

  const pair = readings(null, valueText);
  if (pair.length === 0 || toleranceMax == null) return null;
  // A zero (or absent) lower bound is a one-sided "MAX" spec — no GHD to breach. Same rule as
  // specVerdict.ts, and the window must be usable at all.
  const ghd = toleranceMin != null && toleranceMin !== 0 ? toleranceMin : null;
  if (!(toleranceMax - (ghd ?? 0) > 0)) return null;

  const out = pair.some((r) => r > toleranceMax + EPS || (ghd != null && r < ghd - EPS));
  return out ? 'NG' : 'OK';
};

/** Blocks selectable in the SPC dimension dropdown: scalar-numeric or min/max-pair positions. */
export const selectableBlocks = (blocks: DimensionBlock[]): DimensionBlock[] =>
  blocks.filter((b) => isNumericBlock(b) || isPairBlock(b));

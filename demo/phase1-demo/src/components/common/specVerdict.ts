/**
 * Per-value phán định for a measured dimension, per the QC standard sheet:
 *
 *   GHT = giới hạn trên (= toleranceMax)      GHD = giới hạn dưới (= toleranceMin)
 *   dung sai = GHT − GHD
 *   CBT = GHT − dung sai×10%                  CBD = GHD + dung sai×10%
 *
 *   ○ OK    : CBD ≤ v ≤ CBT           (trong khoảng 80% dung sai bản vẽ)
 *   △ WARN  : trong dung sai nhưng ngoài 80% (sát NG — 10% cận trên / cận dưới)
 *   ✕ NG    : v > GHT hoặc v < GHD
 *
 * `toleranceMin` / `toleranceMax` are ABSOLUTE bounds (LSL / USL), not offsets — matching
 * DimensionBlock, same as specRange.ts.
 */

export type ValueVerdict = 'OK' | 'WARN' | 'NG';

/** Cận trên/dưới band as a fraction of the total tolerance. */
const WARN_BAND = 0.1;

/** Slack so a value sitting exactly on CBT/CBD (e.g. 19.45 from 19.5 − 0.05) stays OK. */
const EPS = 1e-9;

/**
 * Returns null when the value has no numeric spec to judge against (attribute/visual positions,
 * min–max pair text, dims with no parsed bounds) — the caller should leave such cells uncoloured.
 */
export function evaluateValue(
  value: number | null,
  toleranceMin: number | null,
  toleranceMax: number | null,
): ValueVerdict | null {
  if (value == null || toleranceMax == null) return null;

  const ght = toleranceMax;
  // A zero (or absent) lower bound is a one-sided "MAX" spec (e.g. độ đồng trục 0 +0.060/−0.000):
  // there is no GHD to breach, so only the upper side is judged.
  const ghd = toleranceMin != null && toleranceMin !== 0 ? toleranceMin : null;

  const tolerance = ght - (ghd ?? 0);
  if (!(tolerance > 0)) return null;
  const band = tolerance * WARN_BAND;

  if (value > ght + EPS) return 'NG';
  if (ghd != null && value < ghd - EPS) return 'NG';
  if (value > ght - band + EPS) return 'WARN';
  if (ghd != null && value < ghd + band - EPS) return 'WARN';
  return 'OK';
}

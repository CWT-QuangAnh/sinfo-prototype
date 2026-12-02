/**
 * Spec-range formatting for the "nominal ±tol" line shown under a dimension.
 *
 * Mirrors the SpcPane nominal-chip convention (src/pages/iqc/overview/SpcPane.tsx): compact
 * `±x` only when both sides are equal, otherwise the honest two-sided `+hi / −lo` so symmetry
 * is never implied where it doesn't hold. `toleranceMin` / `toleranceMax` are ABSOLUTE bounds
 * (LSL / USL), not offsets — matching DimensionBlock / RecentDimension.
 */

const DECIMALS = 3;

const fmt = (v: number): string => v.toFixed(DECIMALS);

/** A deviation with its own sign — the lower bound is not always below the nominal (e.g. a
 *  "0.097~0.113" band against a 0.090 basic size is +0.023 / +0.007). */
const signed = (v: number): string => (v < 0 ? `−${fmt(-v)}` : `+${fmt(v)}`);

/** `±x` when symmetric about nominal, else `+hi / ±lo` with each side signed; null when any bound is absent. */
export function formatTolerance(
  nominal: number | null,
  toleranceMin: number | null,
  toleranceMax: number | null,
): string | null {
  if (nominal == null || toleranceMin == null || toleranceMax == null) return null;
  const hi = toleranceMax - nominal;
  const lo = nominal - toleranceMin;
  if (Math.abs(hi - lo) < 1e-9) return `±${fmt(hi)}`;
  return `${signed(hi)} / ${signed(toleranceMin - nominal)}`;
}

/** "min ~ max" for a callout that gives the limits but no basic size ("0.097~0.113", nominal null). */
export function formatLimits(toleranceMin: number | null, toleranceMax: number | null): string | null {
  if (toleranceMin == null || toleranceMax == null) return null;
  return `${fmt(toleranceMin)} ~ ${fmt(toleranceMax)}`;
}

/**
 * "nominal ±tol" (e.g. "0.660 ±0.050") for the KÍCH THƯỚC range line.
 * Returns null when there is no numeric spec (visual/attribute dims) so the caller can
 * omit the line entirely rather than fabricate a "0 ±0" range.
 */
export function formatSpecRange(
  nominal: number | null,
  toleranceMin: number | null,
  toleranceMax: number | null,
): string | null {
  const tol = formatTolerance(nominal, toleranceMin, toleranceMax);
  if (nominal == null || tol == null) return null;
  return `${fmt(nominal)} ${tol}`;
}

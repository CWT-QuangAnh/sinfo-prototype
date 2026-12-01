/**
 * SPC stats for a wall lot card, over the values the card actually plots.
 *
 * These MIRROR the backend's `SpcStats` (backend/src/main/java/com/smtv/dashboard/iqc/stats/SpcStats.java)
 * so a card and the SPC detail screen never disagree about the same lot. Two rules carried over from it:
 *
 *  - **Population sd (÷n), not the n−1 sample estimator.** The backend divides by n; matching it matters
 *    because Cpk divides by sd, and on the small n a single lot carries the two differ visibly.
 *  - **Zero variation reports null, not Infinity.** Cp/Cpk are mathematically undefined when every value
 *    is identical. The check is `max === min` rather than `sd === 0` because float noise can leave
 *    sd ≈ 1e-14 on a constant series, which would divide through to an absurd index instead of "—".
 *
 * The wall card plots ONE lot, so these describe that lot — the detail screen's Cpk over a date range is
 * a different (also correct) number at a different grain.
 */

export interface LotStats {
  n: number;
  mean: number;
  /** Population standard deviation (÷n), matching the backend. */
  sd: number;
  /** Null when the fit/capability is undefined: fewer than 2 values, or no variation at all. */
  cpk: number | null;
}

/**
 * @param lsl lower spec limit; null for a one-sided (upper-bound-only) spec
 * @param usl upper spec limit; null for a one-sided (lower-bound-only) spec
 */
export function lotStats(values: number[], lsl: number | null, usl: number | null): LotStats {
  const n = values.length;
  if (n === 0) return { n: 0, mean: 0, sd: 0, cpk: null };

  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / n);

  return { n, mean, sd, cpk: cpk(values, mean, sd, lsl, usl) };
}

function cpk(
  values: number[],
  mean: number,
  sd: number,
  lsl: number | null,
  usl: number | null,
): number | null {
  if (lsl == null && usl == null) return null;
  // Float-robust degenerate check — see the module doc for why this is not `sd === 0`.
  if (Math.max(...values) === Math.min(...values)) return null;

  // One-sided spec → Cpl or Cpu, the distance to the single limit. Two-sided → the nearer limit governs.
  const dist =
    usl == null ? mean - lsl! : lsl == null ? usl - mean : Math.min(usl - mean, mean - lsl);
  return dist / (3 * sd);
}

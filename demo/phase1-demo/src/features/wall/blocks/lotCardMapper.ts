/**
 * Shared helpers for the wall lot-card mappers (iqcMapper + oqcMapper), which inlined byte-identical
 * copies of these. Only the value/spec formatting and the renderability guard are shared; each mapper
 * keeps its own `toLot` because the "position" rule differs on purpose (IQC always prefixes "#code";
 * OQC drops the prefix when the code equals the dimension name).
 */

/** Decimal places implied by a nominal value (e.g. 8.50 → 2). Drives spec/value formatting parity
 *  with the mockup, which formats every figure to the nominal's precision. */
export function decimalsOf(n: number): number {
  const frac = String(n).split('.')[1];
  return frac ? frac.length : 0;
}

/** Decimals every figure of a spec prints at: the WIDEST of nominal/lsl/usl. Nominal alone is not
 *  enough — it arrives as a JSON number, so a 23.0±0.5 spec has nominal 23 (0dp) and its limits would
 *  round to 24/23; a 10.00±0.15 spec would print both limits as "10". */
export function specDecimals(
  nominal: number | null | undefined,
  lsl: number | null | undefined,
  usl: number | null | undefined,
): number {
  return Math.max(
    nominal != null ? decimalsOf(nominal) : 0,
    lsl != null ? decimalsOf(lsl) : 0,
    usl != null ? decimalsOf(usl) : 0,
  );
}

/** Spec label: a centred window reads "nom±tol"; an off-centre one shows the raw "lsl–usl" bounds so
 *  an asymmetric tolerance is never misstated as a symmetric ±. A one-sided callout has no storable
 *  nominal (it sits outside its own window) yet has real bounds — it takes the "lsl–usl" form too,
 *  rather than losing its spec line entirely. */
export function specText(
  nominal: number | null,
  lsl: number | null,
  usl: number | null,
): string {
  // No numeric tolerance window → no spec label (the card renders as a plain value line).
  if (lsl == null || usl == null) return '';
  const d = specDecimals(nominal, lsl, usl);
  if (nominal == null) return `${lsl.toFixed(d)}–${usl.toFixed(d)}`;
  const tolHi = usl - nominal;
  const tolLo = nominal - lsl;
  if (Math.abs(tolHi - tolLo) < 1e-9) {
    return `${nominal.toFixed(d)}±${tolHi.toFixed(d)}`;
  }
  return `${lsl.toFixed(d)}–${usl.toFixed(d)}`;
}

/** Does the nominal deserve its own line? No when it sits ON a bound — one-sided specs (0/-0.2,
 *  25.5–25.6) put nominal exactly at a limit, and two dashed lines on the same pixel just fight over
 *  it: the slate one wins by paint order and the limit looks like it lost its colour. The limit is the
 *  line being read, so the coincident nominal is dropped rather than drawn underneath. */
export function nominalIsDistinct(
  nominal: number | null | undefined,
  lsl: number | null | undefined,
  usl: number | null | undefined,
): boolean {
  if (nominal == null) return false;
  const at = (bound: number | null | undefined) => bound != null && Math.abs(nominal - bound) < 1e-9;
  return !at(lsl) && !at(usl);
}

/** A card backs the sparkline whenever it has at least one numeric sample. A full tolerance window
 *  (nominal/lsl/usl) adds the green band + OOS dots; without it the card still renders as a plain
 *  value line (an attribute/no-tolerance dimension) rather than being dropped from the feed. */
export function isRenderable<C extends { values: readonly unknown[] }>(c: C): boolean {
  return c.values.length > 0;
}

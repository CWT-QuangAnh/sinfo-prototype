/**
 * Shared helpers for IPQC phiếu sheet components.
 * Extracted to avoid duplication across SheetRows, SheetPin, SheetWeld, SpcPanelIpqc.
 */

/** Decimal precision for display — mirrors mockup `dec()` helper. */
export function decimals(nominal: number | null): number {
  const abs = Math.abs(nominal ?? 0);
  if (abs < 10) return 3;
  if (abs < 100) return 2;
  return 1;
}

/**
 * Returns true when `value` falls outside the [lsl, usl] spec limits.
 * A null limit is treated as unbounded on that side.
 */
export function isOutOfSpec(value: number, lsl: number | null, usl: number | null): boolean {
  return (lsl != null && value < lsl) || (usl != null && value > usl);
}

/**
 * Spec-column label: the numeric window "lsl ~ usl [unit]" when both limits exist, else the raw stdText.
 * The IPQC dimension name already carries the tolerance, so the window keeps the Tiêu chuẩn column from
 * just duplicating the Hạng mục cell.
 */
export function stdWindow(item: {
  lsl: number | null;
  usl: number | null;
  unit: string | null;
  stdText: string | null;
}): string {
  if (item.lsl != null && item.usl != null) {
    return `${item.lsl} ~ ${item.usl}${item.unit ? ` ${item.unit}` : ''}`;
  }
  return item.stdText ?? '—';
}

/**
 * Number of reading columns to render: the machine default, widened to the widest item so no measured
 * value is hidden. Real items can exceed the per-machine default (JAM pull rows carry 10 readings, COIL
 * up to 14); a fixed column count would silently truncate the table view.
 */
export function fitReads(machineReads: number, items: { readings: (number | null)[] }[]): number {
  return items.reduce((max, it) => Math.max(max, it.readings.length), machineReads);
}

/**
 * Per-dimension verdict badge: ○ OK / △ Sát NG / ✕ NG / — trống (null). `cls` maps to the sheet
 * `td` classes already used for readings (`ok` green, `warn` orange, `ng` red, `val` neutral) — apply
 * it directly on the `<td>` (not a wrapped `<span>`) so the existing `table.sheet td.*` rules (which
 * bake in `text-align: center`) apply.
 */
export function verdictBadge(verdict: 'OK' | 'NG' | 'WARN' | null): { glyph: string; cls: string } {
  switch (verdict) {
    case 'OK':
      return { glyph: '○', cls: 'ok' };
    case 'WARN':
      return { glyph: '△', cls: 'warn' };
    case 'NG':
      return { glyph: '✕', cls: 'ng' };
    default:
      return { glyph: '—', cls: 'val' };
  }
}

import type { CSSProperties } from 'react';
import { specDecimals } from './lotCardMapper';

/** Format an LSL/USL value at the spec's own precision, so the limit labels read like the spec line
 *  above them. Both limits are passed even when formatting one: a limit's precision belongs to the
 *  whole spec, and deriving it from nominal alone rounds 22.5/23.5 down to a meaningless "23"/"24". */
export function formatLimit(
  value: number,
  nominal: number | null | undefined,
  lsl: number | null | undefined,
  usl: number | null | undefined,
): string {
  return value.toFixed(specDecimals(nominal, lsl, usl));
}

/** Shared look for the LSL/USL value labels overlaid on the wall lot-card charts. The charts stretch
 *  their viewBox (preserveAspectRatio="none"), so labels must be HTML overlays — SVG text would skew.
 *  Coloured --success to match the band edge they annotate: these labels are on screen permanently, so
 *  painting them --danger put standing red on every tile and blunted the wall's one urgent colour. */
export const LIMIT_LABEL_STYLE: CSSProperties = {
  position: 'absolute',
  fontSize: 12,
  lineHeight: 1,
  fontWeight: 600,
  color: 'var(--success)',
  pointerEvents: 'none',
  whiteSpace: 'nowrap',
};

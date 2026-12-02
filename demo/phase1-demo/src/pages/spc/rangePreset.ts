/** SPC time-range presets, shared by the IQC + OQC SPC panes. 'all' = no bounds; 'custom' = the two
 *  date inputs. Extracted so the deep-link param (`spcRange`, set by the wall position drill-down)
 *  is parsed in exactly one place instead of duplicated in each pane. */
export const RANGE_PRESETS = ['all', 'this_month', '3m', '6m', '12m', 'custom'] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

/** Resolve a `spcRange` query param to a RangePreset; unknown/absent → 'all' (the pane default). */
export function parseRangePreset(raw: string | null): RangePreset {
  return (RANGE_PRESETS as readonly string[]).includes(raw ?? '') ? (raw as RangePreset) : 'all';
}

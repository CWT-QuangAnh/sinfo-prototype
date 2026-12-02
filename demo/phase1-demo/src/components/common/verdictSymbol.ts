/**
 * QC verdict-symbol maps shared by the IQC + OQC live feeds (FeedPane / OqcFeedPane), which inlined
 * identical copies. The symbol→chip-class and symbol→result-key maps are vertical-agnostic; the
 * i18n PREFIX stays at each consumer (`iqc.result.*` vs `oqc.result.*` — the warn label differs:
 * 'Sát NG' vs 'Cảnh báo'), so this module exports the raw maps only.
 */

/** QC symbol → chip variant. Source: mockup QC_SYM constants and types.ts verdictSymbol. */
export const SYMBOL_CHIP: Record<string, string> = {
  '○': 'chip-green',
  '△': 'chip-yellow',
  '✕': 'chip-red',
};

/** QC symbol → i18n key suffix (reuses <vertical>.result.ok / warn / ng). */
export const SYMBOL_RESULT_KEY: Record<string, string> = {
  '○': 'ok',
  '△': 'warn',
  '✕': 'ng',
};

/** dd/mm/yyyy from an ISO `YYYY-MM-DD` date (no fabrication on bad input). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

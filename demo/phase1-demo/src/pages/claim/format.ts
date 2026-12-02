// Shared claim formatters — extracted from ClaimPage/ComplaintModal (byte-identical dupes).
import type { ComplaintRow } from '@/api/claim/types';

export const DASH = '—';

/** dd/mm/yyyy from an ISO `YYYY-MM-DD` date (no fabrication on bad/null input). */
export function formatDate(iso: string | null): string {
  if (!iso) return DASH;
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** Occurrence rate: prefer the structured num/den (en-US thousands) over the raw text. */
export function formatRate(r: ComplaintRow): string {
  if (r.rateNum != null && r.rateDen != null) {
    return `${r.rateNum} / ${r.rateDen.toLocaleString('en-US')}`;
  }
  return r.rateText ?? DASH;
}

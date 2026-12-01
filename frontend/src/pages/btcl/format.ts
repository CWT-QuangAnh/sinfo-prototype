// Shared BTCL formatters — mirrors pages/claim/format.ts.
import type { TFunction } from 'i18next';

export const DASH = '—';

/** dd/mm/yyyy from an ISO `YYYY-MM-DD` date (no fabrication on bad/null input). */
export function formatDate(iso: string | null): string {
  if (!iso) return DASH;
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** Current calendar month as `YYYY-MM` — the month filter's default. `now` is
 *  injectable so tests can pin it. */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Month options (`YYYY-MM`, newest first) for the filter `<select>`: every month that has an
 *  incident, plus `current` so "this month" is always selectable even when it has none yet. */
export function monthOptions(occurredOns: (string | null)[], current: string): string[] {
  const set = new Set<string>([current]);
  for (const iso of occurredOns) {
    if (iso && iso.length >= 7) set.add(iso.slice(0, 7));
  }
  return [...set].sort().reverse();
}

/** Localized label for a `YYYY-MM` value (e.g. "Tháng 06/2026" / "2026年06月").
 *  Reuses the shared month-badge format so the filter and the wall tile read identically. */
export function formatMonthLabel(t: TFunction, ym: string): string {
  const [year, month] = ym.split('-');
  return t('wall.monthBadge', { month, year });
}

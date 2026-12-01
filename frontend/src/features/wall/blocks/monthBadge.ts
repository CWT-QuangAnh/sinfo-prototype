import type { TFunction } from 'i18next';

/**
 * Current-month badge for wall block headers (e.g. "Tháng 06/2026" / "2026年06月").
 *
 * Every wall tile (BTCL, IQC, OQC, IPQC) shows *current-month* figures, so the
 * month label must reflect today — not a hardcoded string that silently goes
 * stale at the month boundary. Locale formatting lives in `wall.monthBadge`.
 * `date` is injectable so tests can pin a month without faking the clock.
 */
export function monthBadge(t: TFunction, date: Date = new Date()): string {
  return t('wall.monthBadge', {
    month: String(date.getMonth() + 1).padStart(2, '0'),
    year: date.getFullYear(),
  });
}

/**
 * Current calendar month as a `YYYY-MM` key. The wall passes this to each tile's summary query so
 * the gauge/KPIs are scoped to *this* month (matching the current-month badge) instead of the
 * backend's no-month fallback to the latest month that has data. A current month with no data yet
 * therefore shows honest zeros — product decision 2026-06-23.
 */
export function currentMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

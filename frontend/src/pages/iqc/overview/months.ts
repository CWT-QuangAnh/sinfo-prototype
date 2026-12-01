export type MonthOption = {
  /** `YYYY-MM` — the select option value and filter key. */
  value: string;
  /** `T{m}/{yyyy}` — human label matching the mockup. */
  label: string;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Rolling 12-month window ending at the CURRENT month (browser `new Date()`),
 * newest first. Values are `YYYY-MM`; labels are `T{m}/{yyyy}`. The first entry
 * is the current month and is used as the default selection.
 */
export function buildMonthOptions(now: Date = new Date()): MonthOption[] {
  const out: MonthOption[] = [];
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed
  for (let i = 0; i < 12; i += 1) {
    const d = new Date(year, month - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth(); // 0-indexed
    out.push({ value: `${y}-${pad2(m + 1)}`, label: `T${m + 1}/${y}` });
  }
  return out;
}

/**
 * Map a `YYYY-MM` value to the inclusive ISO date range [first day, last day]
 * of that month, for the `from`/`to` lot filter. Returns empty strings on a
 * malformed value (caller should then omit the range).
 */
export function monthToRange(value: string): { from: string; to: string } {
  const [y, m] = value.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return { from: '', to: '' };
  const lastDay = new Date(y, m, 0).getDate(); // day 0 of next month = last day of this
  return { from: `${y}-${pad2(m)}-01`, to: `${y}-${pad2(m)}-${pad2(lastDay)}` };
}

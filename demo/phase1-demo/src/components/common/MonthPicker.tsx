import { useEffect, useMemo, useRef, useState, KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import './MonthPicker.css';

type Props = {
  /** '' = all months, or a `YYYY-MM` value. */
  value: string;
  onChange: (value: string) => void;
  /** The current calendar month (`YYYY-MM`), highlighted in the grid for quick orientation. */
  currentValue: string;
  /**
   * When true (default) the popup offers an "all months" choice that reports '' and the trigger
   * falls back to {@link allLabel} when nothing is selected. Pass false on screens where a month is
   * mandatory (the value feeds the API directly) so the picker can never clear to all-months.
   */
  clearable?: boolean;
  /** Label for the trigger when nothing is selected, and for the "all months" choice. Required when clearable. */
  allLabel?: string;
  ariaLabel?: string;
};

/**
 * Month picker: a trigger that opens a dark-themed popup with a year stepper and a 12-month grid
 * (no search box). Mirrors the native month-input UX but fully localized + on-theme, reusing the
 * shared dropdown look (see MonthPicker.css). Controlled: selection is reported via onChange.
 */
export function MonthPicker({ value, onChange, allLabel, currentValue, clearable = true, ariaLabel }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number((value || currentValue).slice(0, 4)));
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on click outside the control.
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  // Each time it opens, jump the visible year to the selected (or current) month's year.
  useEffect(() => {
    if (open) setYear(Number((value || currentValue).slice(0, 4)));
  }, [open, value, currentValue]);

  const monthLabel = (ym: string) => {
    const [y, m] = ym.split('-');
    return t('wall.monthBadge', { month: m, year: y });
  };

  const pick = (ym: string) => {
    onChange(ym);
    setOpen(false);
  };

  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);

  return (
    <div className="mp-root" ref={rootRef}>
      <button
        type="button"
        className="select mp-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }}
      >
        {value ? monthLabel(value) : allLabel}
      </button>

      {open && (
        <div className="mp-dropdown" role="dialog" aria-label={ariaLabel}>
          <div className="mp-header">
            <button
              type="button"
              className="mp-nav"
              aria-label={t('monthPicker.prevYear')}
              onClick={() => setYear((y) => y - 1)}
            >
              ‹
            </button>
            <span className="mp-year numeric">{year}</span>
            <button
              type="button"
              className="mp-nav"
              aria-label={t('monthPicker.nextYear')}
              onClick={() => setYear((y) => y + 1)}
            >
              ›
            </button>
          </div>

          {clearable && (
            <button
              type="button"
              className={`mp-all${value === '' ? ' mp-all--active' : ''}`}
              onClick={() => pick('')}
            >
              {allLabel}
            </button>
          )}

          <div className="mp-grid">
            {months.map((m) => {
              const ym = `${year}-${String(m).padStart(2, '0')}`;
              const selected = ym === value;
              return (
                <button
                  key={m}
                  type="button"
                  className={
                    `mp-cell${selected ? ' mp-cell--selected' : ''}` +
                    (ym === currentValue ? ' mp-cell--current' : '')
                  }
                  aria-pressed={selected}
                  onClick={() => pick(ym)}
                >
                  {t('monthPicker.short', { n: m })}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

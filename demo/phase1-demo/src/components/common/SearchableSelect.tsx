import { useEffect, useMemo, useRef, useState, KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import './SearchableSelect.css';

export type SelectOption = { value: string; label: string };

type Props = {
  options: SelectOption[];
  /** currently-selected option value (e.g. 'all' or a stringified id) */
  value: string;
  onChange: (value: string) => void;
  /** shown on the trigger when nothing meaningful is selected */
  placeholder?: string;
  /** placeholder inside the search input */
  searchPlaceholder?: string;
  id?: string;
  disabled?: boolean;
  ariaLabel?: string;
};

/**
 * Lightweight client-side searchable select. Purely presentational + controlled:
 * options come in as a prop, selection is reported via onChange. No data hooks,
 * no fetching — filtering is a case-insensitive substring match over `label`.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  id,
  disabled,
  ariaLabel,
}: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value),
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  // Keep the highlighted index within the bounds of the filtered list.
  useEffect(() => {
    setHighlight((h) => (filtered.length === 0 ? 0 : Math.min(h, filtered.length - 1)));
  }, [filtered.length]);

  // Autofocus the search input whenever the panel opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Close on outside pointer/mouse interaction.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: Event) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        close();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  function openPanel() {
    if (disabled) return;
    setQuery('');
    setHighlight(0);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setQuery('');
  }

  function select(option: SelectOption) {
    onChange(option.value);
    close();
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ') {
      e.preventDefault();
      openPanel();
    }
  }

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (filtered.length === 0 ? 0 : (h + 1) % filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) =>
        filtered.length === 0 ? 0 : (h - 1 + filtered.length) % filtered.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const option = filtered[highlight];
      if (option) select(option);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  const listboxId = id ? `${id}-listbox` : undefined;
  const optionId = (index: number) =>
    id ? `${id}-option-${index}` : undefined;

  return (
    <div className="ss-root" ref={rootRef}>
      <button
        type="button"
        id={id}
        className="select ss-trigger"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? close() : openPanel())}
        onKeyDown={onTriggerKeyDown}
      >
        {selected ? selected.label : placeholder ?? ''}
      </button>

      {open && (
        <div className="ss-dropdown">
          <input
            ref={inputRef}
            type="text"
            className="ss-search"
            value={query}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder ?? ariaLabel}
            aria-controls={listboxId}
            aria-activedescendant={
              filtered.length > 0 ? optionId(highlight) : undefined
            }
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlight(0);
            }}
            onKeyDown={onInputKeyDown}
          />
          <ul className="ss-list" role="listbox" id={listboxId} aria-label={ariaLabel}>
            {filtered.length === 0 ? (
              <li className="ss-no-results" role="presentation">
                {t('common.search.noResults')}
              </li>
            ) : (
              filtered.map((option, index) => (
                <li
                  key={option.value}
                  id={optionId(index)}
                  role="option"
                  aria-selected={option.value === value}
                  className={
                    'ss-option' + (index === highlight ? ' ss-option--active' : '')
                  }
                  onMouseEnter={() => setHighlight(index)}
                  onClick={() => select(option)}
                >
                  {option.label}
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

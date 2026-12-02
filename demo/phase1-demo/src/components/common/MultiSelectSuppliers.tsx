import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSupplierOptions } from '@/api/master/suppliers';

export default function MultiSelectSuppliers({
  value,
  onChange,
  id,
}: {
  value: number[];
  onChange: (ids: number[]) => void;
  id?: string;
}) {
  const { t } = useTranslation();
  const suppliers = useSupplierOptions();
  const [filter, setFilter] = useState('');

  const options = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (suppliers.data ?? [])
      .filter((s) => !f || s.code.toLowerCase().includes(f) || s.nameVi.toLowerCase().includes(f));
  }, [suppliers.data, filter]);

  const selected = new Set(value);
  const toggle = (sid: number) => {
    const next = new Set(selected);
    if (next.has(sid)) next.delete(sid);
    else next.add(sid);
    onChange([...next]);
  };

  // Chips for every selected NCC — shown in the input even when the filter hides them from the list,
  // so the current selection is always visible at a glance (and removable) without scrolling.
  const selectedSuppliers = useMemo(
    () => (suppliers.data ?? []).filter((s) => value.includes(s.id)),
    [suppliers.data, value],
  );

  return (
    <div id={id}>
      <div
        className="flex flex-wrap items-center gap-1 mb-2"
        style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', minHeight: 40 }}
      >
        {selectedSuppliers.map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1 numeric font-semibold"
            style={{ background: 'rgba(148,163,184,0.15)', borderRadius: 6, padding: '2px 6px', fontSize: 12 }}
          >
            {s.code}
            <button
              type="button"
              onClick={() => toggle(s.id)}
              aria-label={`${t('common.button.delete')} ${s.code}`}
              style={{ color: 'var(--muted)', lineHeight: 1, fontSize: 14, cursor: 'pointer' }}
            >
              ×
            </button>
          </span>
        ))}
        <input
          style={{ flex: 1, minWidth: 120, border: 'none', outline: 'none', background: 'transparent', color: 'inherit', fontSize: 13 }}
          placeholder={selectedSuppliers.length === 0 ? t('settings.iqcComponents.supplierFilter') : ''}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <div
        className="flex flex-col gap-1"
        style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: 8 }}
      >
        {options.map((s) => (
          <label key={s.id} className="flex items-center gap-2" style={{ cursor: 'pointer', fontSize: 13 }}>
            <input
              type="checkbox"
              checked={selected.has(s.id)}
              onChange={() => toggle(s.id)}
              data-supplier-code={s.code}
            />
            <span className="numeric font-semibold">{s.code}</span>
            <span style={{ color: 'var(--muted)' }}>{s.nameVi}</span>
          </label>
        ))}
        {options.length === 0 && (
          <div className="help" style={{ color: 'var(--muted)' }}>{t('settings.iqcComponents.noSuppliers')}</div>
        )}
      </div>
    </div>
  );
}

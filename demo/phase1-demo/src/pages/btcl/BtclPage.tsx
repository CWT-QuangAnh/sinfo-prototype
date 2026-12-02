// BtclPage — mockup/detail-btcl.html 1:1 (data layer swapped to API).
// DIVERGENCES (decided in plan 2026-06-12-b-btcl, all fail-loud):
//  - The mockup's fabricated columns (Mã vụ / Người ghi / Hành động xử lý) and hardcoded customer
//    list are DROPPED — replaced with the real parsed fields (Mã linh kiện, Nhà cung cấp, Tỷ lệ).
//  - Supplier (NCC) filter options list EVERY supplier in the master (the BTCL ETL auto-creates each
//    incident's NCC), so a supplier with no incident this month is still selectable (honest empty
//    table) — not limited to the loaded rows. Rows carry the resolved supplierCode; we filter by it.
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import IqcShell from '@/pages/iqc/IqcShell';
import { useBtclList } from '@/api/btcl/list';
import { useSupplierOptions } from '@/api/master/suppliers';
import type { BtclIncidentRow, BtclType, BtclCategory } from '@/api/btcl/types';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { MonthPicker } from '@/components/common/MonthPicker';
import { useResetWhenOutOfOptions } from '@/hooks/useResetWhenOutOfOptions';
import BtclIncidentModal from './BtclIncidentModal';
import { DASH, formatDate, currentMonth } from './format';

const TYPE_TABS = ['all', 'BTCL', 'TTCL'] as const;
type TypeKey = (typeof TYPE_TABS)[number];
const CATEGORIES: BtclCategory[] = ['LINH_KIEN', 'THIET_KE', 'SAN_XUAT'];

/** BTCL→red, TTCL→yellow (mockup typeChip). */
const TYPE_CHIP: Record<BtclType, string> = {
  BTCL: 'chip chip-red',
  TTCL: 'chip chip-yellow',
};

const isTypeTab = (v: string | null): v is TypeKey =>
  v === 'BTCL' || v === 'TTCL';
const isCategory = (v: string | null): v is BtclCategory =>
  v === 'LINH_KIEN' || v === 'THIET_KE' || v === 'SAN_XUAT';

export default function BtclPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data } = useBtclList();
  const rows: BtclIncidentRow[] = data ?? [];
  const { data: supplierMaster = [] } = useSupplierOptions();

  // Deep-link preselect (init-only, not a live URL binding — mirrors ClaimPage).
  const [type, setType] = useState<TypeKey>(isTypeTab(params.get('type')) ? params.get('type') as TypeKey : 'all');
  // Month scope (`YYYY-MM`) — defaults to the current month so the screen opens on "this month",
  // matching the wall tile. Empty string = all months (the native picker stays clearable).
  const [month, setMonth] = useState<string>(() => currentMonth());
  const [supplier, setSupplier] = useState('all');
  const [category, setCategory] = useState<string>(isCategory(params.get('cat')) ? params.get('cat')! : 'all');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState<BtclIncidentRow | null>(null);

  // NCC options = the full supplier master (value = stable code, label = display name), sorted by
  // name. Rows carry the resolved supplierCode, so the filter matches on code, not the verbatim name.
  const supplierCodes = useMemo(
    () => supplierMaster.filter((s) => s.code).map((s) => s.code),
    [supplierMaster],
  );
  const supplierSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('btcl.overview.filter.all') },
      ...[...supplierMaster]
        .filter((s) => s.code)
        .sort((a, b) => a.nameVi.localeCompare(b.nameVi))
        .map((s) => ({ value: s.code, label: s.code })),
    ],
    [supplierMaster, t],
  );

  // Snap a supplier that vanished from the master (e.g. after a refetch) back to 'all' so the chooser
  // never renders blank over a silently-empty table.
  useResetWhenOutOfOptions(supplier, supplierCodes, () => setSupplier('all'));

  // Panel filters (supplier + category + search) applied before tab counts and the table filter,
  // mirroring the mockup's applyFilters('type'): tab counts reflect panel filters, not the tab.
  const filteredByPanel = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const monthOk = !month || (r.occurredOn ?? '').startsWith(month);
      const supplierOk = supplier === 'all' || r.supplierCode === supplier;
      const categoryOk = category === 'all' || r.category === category;
      const haystack = `${r.partCode ?? ''} ${r.defectName ?? ''}`.toLowerCase();
      const searchOk = !q || haystack.includes(q);
      return monthOk && supplierOk && categoryOk && searchOk;
    });
  }, [rows, month, supplier, category, search]);

  const tabCounts = useMemo(
    () => ({
      all: filteredByPanel.length,
      BTCL: filteredByPanel.filter((r) => r.type === 'BTCL').length,
      TTCL: filteredByPanel.filter((r) => r.type === 'TTCL').length,
    }),
    [filteredByPanel],
  );

  const visible = useMemo(
    () => (type === 'all' ? filteredByPanel : filteredByPanel.filter((r) => r.type === type)),
    [filteredByPanel, type],
  );

  const reset = () => {
    setType('all');
    setMonth(currentMonth());
    setSupplier('all');
    setCategory('all');
    setSearch('');
  };

  return (
    <IqcShell current={t('btcl.title')}>
      {/* Page header + type tabs */}
      <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1
            className="text-2xl font-bold"
            style={{ color: 'var(--accent-2)', textShadow: '0 0 14px rgba(125,211,252,0.3)' }}
          >
            {t('btcl.overview.heading')}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            {t('btcl.overview.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {TYPE_TABS.map((k) => (
            <button
              key={k}
              className={`tab ${type === k ? 'active' : ''}`}
              onClick={() => setType(k)}
            >
              {t(`btcl.overview.tab.${k}`)} <span className="numeric ml-1">({tabCounts[k]})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Filter bar */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: '260px 260px 260px 260px 110px' }}>
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('btcl.overview.filter.month')}
            </label>
            <MonthPicker
              value={month}
              onChange={setMonth}
              allLabel={t('btcl.overview.filter.all')}
              currentValue={currentMonth()}
              ariaLabel={t('btcl.overview.filter.month')}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('btcl.overview.filter.supplier')}
            </label>
            <SearchableSelect
              options={supplierSelectOptions}
              value={supplier}
              onChange={setSupplier}
              searchPlaceholder={t('btcl.overview.filter.search_supplier')}
              ariaLabel={t('btcl.overview.filter.supplier')}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('btcl.overview.filter.category')}
            </label>
            <select
              className="select w-full"
              aria-label={t('btcl.overview.filter.category')}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">{t('btcl.overview.filter.all')}</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`btcl.category.${c}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('btcl.overview.filter.search')}
            </label>
            <input
              type="text"
              className="input w-full"
              aria-label={t('btcl.overview.filter.search')}
              placeholder={t('btcl.overview.filter.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button className="btn btn-ghost" onClick={reset}>
            {t('btcl.overview.filter.reset')}
          </button>
        </div>
      </div>

      {/* Incident list table */}
      <section className="panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('btcl.overview.list.heading')}
          </h2>
          <span className="text-sm" style={{ color: 'var(--muted)' }}>
            {t('btcl.overview.list.results', { count: visible.length })}
          </span>
        </div>
        <div style={{ maxHeight: 620, overflow: 'auto' }}>
          <table className="detail">
            <thead>
              <tr>
                <th>{t('btcl.overview.table.date')}</th>
                <th>{t('btcl.overview.table.partCode')}</th>
                <th>{t('btcl.overview.table.type')}</th>
                <th>{t('btcl.overview.table.supplier')}</th>
                <th>{t('btcl.overview.table.category')}</th>
                <th>{t('btcl.overview.table.defectName')}</th>
                <th>{t('btcl.overview.table.rate')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={7} className="center" style={{ color: 'var(--muted)', padding: 40 }}>
                    {t('btcl.overview.empty')}
                  </td>
                </tr>
              )}
              {visible.map((r) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  aria-label={`${r.partCode ?? DASH} · ${r.type}`}
                  onClick={() => setSelected(r)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelected(r);
                    }
                  }}
                >
                  <td className="numeric" style={{ color: 'var(--muted)' }}>
                    {formatDate(r.occurredOn)}
                  </td>
                  <td className="numeric font-semibold" style={{ color: 'var(--accent)' }}>
                    {r.partCode ?? DASH}
                  </td>
                  <td>
                    <span className={TYPE_CHIP[r.type]}>{r.type}</span>
                  </td>
                  <td className="font-semibold">{r.supplierCode ?? DASH}</td>
                  <td style={{ color: 'var(--muted)' }}>
                    {r.category ? t(`btcl.category.${r.category}`) : DASH}
                  </td>
                  <td className="wrap">{r.defectName ?? DASH}</td>
                  <td>
                    <span className="numeric">{r.rateText ?? DASH}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && <BtclIncidentModal row={selected} onClose={() => setSelected(null)} />}
    </IqcShell>
  );
}

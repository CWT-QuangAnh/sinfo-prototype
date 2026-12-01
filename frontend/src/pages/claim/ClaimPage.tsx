// ClaimPage — mockup/detail-claim.html 1:1 (data layer only swapped to API).
// DIVERGENCES (decided in plan 2026-06-11-b-claim, all fail-loud):
//  - KPI big numbers are YEAR totals from /dashboard/complaints/summary (static, NOT filter-reactive).
//  - 'Hành động xử lý' modal card + no-op buttons (Email NCC / Cập nhật trạng thái) OMITTED — no backing data.
//  - Customer filter lists the full customer master and keys off the customer FK code (same as OQC).
//    The mockup's hardcoded list is stale.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import IqcShell from '@/pages/iqc/IqcShell';
import { useComplaints } from '@/api/claim/complaints';
import type { ClaimCategory, ComplaintRow } from '@/api/claim/types';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { useResetWhenOutOfOptions } from '@/hooks/useResetWhenOutOfOptions';
import { useCustomerOptions } from '@/api/master/customers';
import ComplaintModal from './ComplaintModal';
import { DASH, formatDate, formatRate } from './format';

/** URL ?cat= shortcodes → category (mirrors the mockup's CLAIM|TT|HT URL params). */
const CAT_PARAM: Record<string, ClaimCategory> = {
  CLAIM: 'CLAIM',
  TT: 'QUALITY_INFO',
  HT: 'COOPERATION',
};
const CHIP_CLASS: Record<ClaimCategory, string> = {
  CLAIM: 'chip chip-red',
  QUALITY_INFO: 'chip chip-yellow',
  COOPERATION: 'chip chip-cyan',
};
/** Category → tab i18n key (mirrors the 4-tab order in the mockup). */
const TAB_I18N: Record<ClaimCategory, string> = {
  CLAIM: 'claim.overview.tab.claim',
  QUALITY_INFO: 'claim.overview.tab.qualityInfo',
  COOPERATION: 'claim.overview.tab.cooperation',
};
const TAB_ORDER: ClaimCategory[] = ['CLAIM', 'QUALITY_INFO', 'COOPERATION'];

type TabKey = 'all' | ClaimCategory;

export default function ClaimPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();

  const { data } = useComplaints();
  // List is scoped to the current calendar year (by occurredDate). Null-date rows have no year,
  // so they're excluded. Backend order is preserved — the filter does NOT re-sort.
  const currentYear = String(new Date().getFullYear());
  const rows: ComplaintRow[] = (data?.items ?? []).filter(
    (r) => r.occurredDate != null && r.occurredDate.slice(0, 4) === currentYear,
  );
  const { data: customers = [] } = useCustomerOptions();

  // Tab + filters init from URL params (cat=CLAIM|TT|HT, ncc=<name>); else defaults.
  // Init-only: a deep-link preselect, NOT a live URL binding — re-navigating to /claim?cat=…
  // while already mounted won't re-sync (intentional, matches the wall deep-link flow).
  const initTab: TabKey = CAT_PARAM[params.get('cat') ?? ''] ?? 'all';
  const [tab, setTab] = useState<TabKey>(initTab);
  // Filter value is a master customer CODE (or 'all') — same as the OQC screens. Complaints carry the
  // code via the customer FK; the verbatim customerName stays the table display.
  const [customer, setCustomer] = useState('all');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState<ComplaintRow | null>(null);

  // Customer options = the full customer master (every customer is listable, even those with no
  // complaints). Value = code (keys off the complaint's customer FK code); label = name so the
  // chooser reads by customer name — same representation as the OQC screens.
  const customerCodes = useMemo(
    () => [...new Set(customers.map((c) => c.code))].sort(),
    [customers],
  );
  const customerSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('claim.overview.filter.all') },
      ...[...customers]
        .filter((c) => c.code)
        .sort((a, b) => a.nameVi.localeCompare(b.nameVi))
        .map((c) => ({ value: c.code, label: c.code })),
    ],
    [customers, t],
  );

  // Resolve a deep-link ?ncc= to a master code once the master loads. The wall passes a customer NAME
  // (ClaimActiveCustomer.name); a code also works. Applied once so it never fights a later user pick.
  const rawNcc = params.get('ncc');
  const deepLinkCode = useMemo(() => {
    if (!rawNcc) return null;
    const v = rawNcc.trim().toLowerCase();
    const hit = customers.find(
      (c) => c.code.toLowerCase() === v || c.nameVi.trim().toLowerCase() === v,
    );
    return hit?.code ?? null;
  }, [rawNcc, customers]);
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    if (!deepLinkApplied.current && deepLinkCode) {
      setCustomer(deepLinkCode);
      deepLinkApplied.current = true;
    }
  }, [deepLinkCode]);

  // Snap a stale/typo'd ?ncc= deep-link (or a customer that vanished from the master) back to 'all'
  // so the chooser never renders blank over a silently-empty table.
  useResetWhenOutOfOptions(customer, customerCodes, () => setCustomer('all'));

  // Panel filters (customer + search) — applied before tab counts and the table filter,
  // mirroring the mockup's applyFilters('cat'): tab counts reflect panel filters, not the tab.
  const filteredByPanel = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const custOk = customer === 'all' || r.customerCode === customer;
      const haystack = `${r.productCode ?? ''} ${r.customerPartCode ?? ''} ${r.defectName ?? ''}`.toLowerCase();
      const searchOk = !q || haystack.includes(q);
      return custOk && searchOk;
    });
  }, [rows, customer, search]);

  const tabCounts = useMemo(
    () => ({
      all: filteredByPanel.length,
      CLAIM: filteredByPanel.filter((r) => r.category === 'CLAIM').length,
      QUALITY_INFO: filteredByPanel.filter((r) => r.category === 'QUALITY_INFO').length,
      COOPERATION: filteredByPanel.filter((r) => r.category === 'COOPERATION').length,
    }),
    [filteredByPanel],
  );

  const visible = useMemo(
    () => (tab === 'all' ? filteredByPanel : filteredByPanel.filter((r) => r.category === tab)),
    [filteredByPanel, tab],
  );

  const reset = () => {
    setTab('all');
    setCustomer('all');
    setSearch('');
  };

  return (
    <IqcShell current={t('claim.title')}>
      {/* Page header + tabs */}
      <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
        <h1
          className="text-2xl font-bold"
          style={{ color: 'var(--accent-2)', textShadow: '0 0 14px rgba(125,211,252,0.3)' }}
        >
          {t('claim.overview.heading')}
        </h1>
        <div className="flex items-center gap-2">
          <button className={`tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
            {t('claim.overview.tab.all')} <span className="numeric ml-1">({tabCounts.all})</span>
          </button>
          {TAB_ORDER.map((c) => (
            <button key={c} className={`tab ${tab === c ? 'active' : ''}`} onClick={() => setTab(c)}>
              {t(TAB_I18N[c])} <span className="numeric ml-1">({tabCounts[c]})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Filter bar — category lives in the count-bearing tabs above, so it is NOT duplicated here. */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: '260px 260px 110px' }}>
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('claim.overview.filter.customer')}
            </label>
            <SearchableSelect
              options={customerSelectOptions}
              value={customer}
              onChange={setCustomer}
              searchPlaceholder={t('claim.overview.filter.search_customer')}
              ariaLabel={t('claim.overview.filter.customer')}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('claim.overview.filter.search')}
            </label>
            <input
              type="text"
              className="input w-full"
              aria-label={t('claim.overview.filter.search')}
              placeholder={t('claim.overview.filter.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button className="btn btn-ghost justify-center" onClick={reset}>
            {t('claim.overview.filter.reset')}
          </button>
        </div>
      </div>

      {/* Claim list table */}
      <section className="panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('claim.overview.list.heading')}
          </h2>
          <span className="text-sm" style={{ color: 'var(--muted)' }}>
            {t('claim.overview.list.results', { count: visible.length })}
          </span>
        </div>
        <div style={{ maxHeight: 620, overflow: 'auto' }}>
          <table className="detail">
            <thead>
              <tr>
                <th>{t('claim.overview.table.stt')}</th>
                <th>{t('claim.overview.table.productCode')}</th>
                <th>{t('claim.overview.table.customerPartCode')}</th>
                <th>{t('claim.overview.table.defectName')}</th>
                <th>{t('claim.overview.table.customer')}</th>
                <th>{t('claim.overview.table.occurredDate')}</th>
                <th>{t('claim.overview.table.lotNo')}</th>
                <th>{t('claim.overview.table.rate')}</th>
                <th>{t('claim.overview.table.category')}</th>
                <th className="num">{t('claim.overview.table.count')}</th>
                <th className="num">{t('claim.overview.table.totalMonth')}</th>
                <th className="num">{t('claim.overview.table.totalYear')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={12} className="center" style={{ color: 'var(--muted)', padding: 40 }}>
                    {t('claim.overview.empty')}
                  </td>
                </tr>
              )}
              {visible.map((r, i) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  aria-label={`${r.productCode ?? DASH} · ${r.customerCode ?? DASH}`}
                  onClick={() => setSelected(r)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelected(r);
                    }
                  }}
                >
                  <td className="numeric center" style={{ color: 'var(--muted)' }}>
                    {i + 1}
                  </td>
                  <td className="numeric font-semibold" style={{ color: 'var(--accent)' }}>
                    {r.productCode ?? DASH}
                  </td>
                  <td className="numeric" style={{ color: 'var(--muted)' }}>
                    {r.customerPartCode ?? DASH}
                  </td>
                  <td className="wrap">{r.defectName ?? DASH}</td>
                  <td className="font-semibold">{r.customerCode ?? DASH}</td>
                  <td className="numeric" style={{ color: 'var(--muted)' }}>
                    {formatDate(r.occurredDate)}
                  </td>
                  <td className="numeric" style={{ color: 'var(--muted)' }}>
                    {r.lotNo ?? DASH}
                  </td>
                  <td>
                    <span className="numeric">{formatRate(r)}</span>
                  </td>
                  <td>
                    <span className={CHIP_CLASS[r.category]}>{t(`claim.category.${r.category}`)}</span>
                  </td>
                  <td className="numeric num">{r.occurrenceCount}</td>
                  <td className="numeric num">{r.totalMonth ?? DASH}</td>
                  <td className="numeric num">{r.totalYear ?? DASH}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && <ComplaintModal row={selected} onClose={() => setSelected(null)} />}
    </IqcShell>
  );
}

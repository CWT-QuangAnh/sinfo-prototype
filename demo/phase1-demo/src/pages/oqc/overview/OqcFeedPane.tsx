import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useOqcRecentMeasurements, OqcRecentMeasurement } from '@/api/oqc/measurements';
import { useOqcComponentOptions } from '@/api/oqc/components';
import { useCustomerOptions } from '@/api/master/customers';
import { SYMBOL_RESULT_KEY, formatDate } from '@/components/common/verdictSymbol';
import { formatSpecRange } from '@/components/common/specRange';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { useResetWhenOutOfOptions } from '@/hooks/useResetWhenOutOfOptions';
import FilterField from '@/components/common/FilterField';

/**
 * Live OQC measurement feed — most-recent per-sample readings from useOqcRecentMeasurements (polled).
 *
 * The OQC recent payload carries customerCode; the KH column renders it directly (code only,
 * "—" when null). Filters (Kết quả /
 * Khách hàng / Mã linh kiện) are applied client-side over the loaded rows
 * — the endpoint takes only `limit`, but the payload carries the fields, so the mockup's filter bar
 * is honoured honestly. The Khách hàng options are sourced from the full customer master (so the
 * list is complete, not just the loaded window); Mã linh kiện options stay row-derived.
 * inspectionDate is date-only (no per-measurement timestamp) →
 * rendered dd/mm/yyyy with no fabricated time; the live-dot subtitle shows the client refresh time.
 */
const LIMIT = 30;

const DASH = '—';

type VerdictFilter = 'all' | 'ok' | 'warn' | 'ng';

/** Phiếu (document) icon — matches the IQC feed's "Thao tác" icon (mockup data-act="phieu"). */
function PhieuIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h8" />
      <path d="M8 9h1.5" />
    </svg>
  );
}

/** SPC (bar-chart) icon — matches the IQC feed's "Thao tác" icon (mockup data-act="spc"). */
function SpcIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18" />
      <rect x="7" y="11" width="3" height="7" />
      <rect x="12" y="7" width="3" height="11" />
      <rect x="17" y="4" width="3" height="14" />
    </svg>
  );
}

/**
 * SPC deep-link for a feed row → the OQC SPC pane pre-targeted at this lot/component/dimension. Needs
 * both the component PK and the drawing-dimension PK (the pane resolves spcComponent + spcDim by id);
 * returns null when either is absent so the SPC icon renders disabled instead of a dead link.
 */
function spcLinkFor(r: OqcRecentMeasurement): string | null {
  if (r.componentId == null || r.drawingDimId == null) return null;
  const params = new URLSearchParams({
    spcComponent: String(r.componentId),
    spcDim: String(r.drawingDimId),
    spcRange: 'this_month',
  });
  if (r.oqcLotId != null) params.set('spcLot', String(r.oqcLotId));
  return `/oqc?${params.toString()}#spc`;
}

export default function OqcFeedPane() {
  const { t } = useTranslation();
  const [verdict, setVerdict] = useState<VerdictFilter>('all');
  const [customer, setCustomer] = useState('all');
  const [component, setComponent] = useState('all');

  const { data: rows = [], isLoading } = useOqcRecentMeasurements(LIMIT);
  const { data: components = [] } = useOqcComponentOptions();
  const { data: customers = [] } = useCustomerOptions();

  // code → nameVi, kept as the fallback label when a component has no internal part no.
  const nameByCode = useMemo(() => {
    const map = new Map<string, string>();
    components.forEach((c) => map.set(c.code, c.nameVi));
    return map;
  }, [components]);

  // code → internal mã linh kiện (OqcLot.partNo, e.g. D02MKT-001), used to label the component
  // filter dropdown ("customer code — mã linh kiện"), mirroring the list/SPC selectors.
  const maLinhKienByCode = useMemo(() => {
    const map = new Map<string, string>();
    components.forEach((c) => {
      if (c.partNo) map.set(c.code, c.partNo);
    });
    return map;
  }, [components]);

  // Customer options come from the full customer master so the chooser lists every customer in the
  // system, not only those present in the currently-loaded feed window. Component options stay
  // row-derived (still client-side filters applied over the loaded rows).
  const customerValues = useMemo(
    () => [...new Set(customers.map((c) => c.code).filter((v): v is string => !!v))].sort(),
    [customers],
  );
  const componentValues = useMemo(
    () => [...new Set(rows.map((r) => r.componentCode).filter((v): v is string => !!v))].sort(),
    [rows],
  );

  // Value = customer code (matches r.customerCode); label = code so the chooser reads by customer code.
  const customerSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('oqc.overview.filter.all') },
      ...[...customers]
        .filter((c) => c.code)
        .sort((a, b) => a.nameVi.localeCompare(b.nameVi))
        .map((c) => ({ value: c.code, label: c.code })),
    ],
    [customers, t],
  );
  const componentSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('oqc.overview.filter.all') },
      ...componentValues.map((c) => {
        const suffix = maLinhKienByCode.get(c) ?? nameByCode.get(c);
        return { value: c, label: suffix ? `${c} — ${suffix}` : c };
      }),
    ],
    [componentValues, maLinhKienByCode, nameByCode, t],
  );

  // The feed window churns on every poll — snap a component that left the loaded rows back to 'all'
  // so the chooser never renders blank over a silently-empty table. Customer comes from the stable
  // master list, so it only resets if a customer is removed from master.
  useResetWhenOutOfOptions(customer, customerValues, () => setCustomer('all'));
  useResetWhenOutOfOptions(component, componentValues, () => setComponent('all'));

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (verdict === 'all' || SYMBOL_RESULT_KEY[r.verdictSymbol ?? ''] === verdict) &&
          (customer === 'all' || r.customerCode === customer) &&
          (component === 'all' || r.componentCode === component),
      ),
    [rows, verdict, customer, component],
  );

  const reset = () => {
    setVerdict('all');
    setCustomer('all');
    setComponent('all');
  };

  return (
    <section data-testid="oqc-pane-feed">
      {/* Filter bar — all client-side over loaded rows (payload carries the fields). */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: '260px 260px 260px 110px' }}>
          <FilterField label={t('oqc.overview.feed.filter_result')}>
            <select
              className="select w-full"
              aria-label={t('oqc.overview.feed.filter_result')}
              value={verdict}
              onChange={(e) => setVerdict(e.target.value as VerdictFilter)}
            >
              <option value="all">{t('oqc.overview.filter.all')}</option>
              <option value="ok">{t('oqc.result.ok')}</option>
              <option value="warn">{t('oqc.result.warn')}</option>
              <option value="ng">{t('oqc.result.ng')}</option>
            </select>
          </FilterField>
          <FilterField label={t('oqc.overview.feed.filter_customer')}>
            <SearchableSelect
              options={customerSelectOptions}
              value={customer}
              onChange={setCustomer}
              searchPlaceholder={t('oqc.overview.filter.search_customer')}
              ariaLabel={t('oqc.overview.feed.filter_customer')}
            />
          </FilterField>
          <FilterField label={t('oqc.overview.feed.filter_component')}>
            <SearchableSelect
              options={componentSelectOptions}
              value={component}
              onChange={setComponent}
              searchPlaceholder={t('oqc.overview.filter.search_component')}
              ariaLabel={t('oqc.overview.feed.filter_component')}
            />
          </FilterField>
          <button className="btn btn-ghost w-full justify-center" style={{ height: 38 }} onClick={reset}>
            {t('oqc.overview.filter.reset')}
          </button>
        </div>
      </div>

      {/* Table */}
      <section className="panel overflow-hidden">
        <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('oqc.overview.feed.title')}{' '}
            <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 13 }}>
              {t('oqc.overview.feed.subtitle')}
            </span>
          </h2>
        </div>
        <div style={{ maxHeight: 600, overflow: 'auto' }}>
          <table className="detail" data-testid="oqc-feed-table">
            <thead>
              <tr>
                <th className="num">{t('oqc.overview.feed.col_stt')}</th>
                <th>{t('oqc.overview.feed.col_time')}</th>
                <th>{t('oqc.overview.feed.col_component')}</th>
                <th>{t('oqc.overview.feed.col_ncc')}</th>
                <th>{t('oqc.overview.feed.col_item')}</th>
                <th style={{ textAlign: 'right' }}>{t('oqc.overview.feed.col_value')}</th>
                <th className="center">{t('oqc.overview.feed.col_action')}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={7} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('common.label.loading')}
                  </td>
                </tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('oqc.overview.feed.empty')}
                  </td>
                </tr>
              )}
              {!isLoading &&
                filtered.map((r, i) => {
                  // Mirror the "Danh sách đo" table: internal mã linh kiện (partNo) on top, the
                  // customer drawing code as the grey sub-line. Fall back to the drawing code alone
                  // when a component has no internal part no (never show the same code twice).
                  const maLinhKien = r.componentCode ? maLinhKienByCode.get(r.componentCode) ?? null : null;
                  const codePrimary = maLinhKien ?? r.componentCode ?? DASH;
                  const codeSecondary =
                    maLinhKien && r.componentCode && maLinhKien !== r.componentCode ? r.componentCode : null;
                  const range = formatSpecRange(r.nominal, r.toleranceMin, r.toleranceMax);
                  const spcLink = spcLinkFor(r);
                  return (
                    <tr key={`${r.dimensionCode}-${r.lotNo}-${i}`}>
                      <td className="num numeric" style={{ color: 'var(--muted)' }}>{i + 1}</td>
                      <td className="numeric">{formatDate(r.inspectionDate)}</td>
                      <td>
                        <div className="numeric" style={{ fontWeight: 600 }}>{codePrimary}</div>
                        {codeSecondary && (
                          <div className="numeric" style={{ color: 'var(--muted-2)', fontSize: 11, marginTop: 2 }}>
                            {codeSecondary}
                          </div>
                        )}
                      </td>
                      <td>{r.customerCode ?? DASH}</td>
                      {/* Hạng mục: the dimension on top with the "nominal ±tol" spec range on a second
                          line (IQC feed parity); the range is omitted when the dim has no numeric spec. */}
                      <td>
                        <div className="numeric">{r.dimensionCode}</div>
                        {range && (
                          <div className="numeric" style={{ color: 'var(--muted)', fontSize: 11, marginTop: 2 }}>
                            {range}
                          </div>
                        )}
                      </td>
                      <td className="numeric" style={{ textAlign: 'right' }}>{r.value}</td>
                      {/* Thao tác: two icons (IQC parity) — phiếu (→ phiếu by lot id) and SPC
                          (→ SPC chart deep-link). Each is disabled (no link) when unavailable:
                          phiếu when the row has no lot, SPC when the dimension can't be resolved. */}
                      <td className="center">
                        <div className="flex items-center justify-center gap-1.5">
                          {r.oqcLotId != null ? (
                            <Link
                              to={`/oqc/phieu/${r.oqcLotId}`}
                              className="act-btn"
                              aria-label={t('oqc.overview.feed.view_title')}
                              title={t('oqc.overview.feed.view_title')}
                            >
                              <PhieuIcon />
                            </Link>
                          ) : (
                            <span
                              className="act-btn"
                              style={{ opacity: 0.3, cursor: 'not-allowed' }}
                              aria-disabled="true"
                              title={t('oqc.overview.feed.view_disabled')}
                            >
                              <PhieuIcon />
                            </span>
                          )}
                          {spcLink ? (
                            <Link
                              to={spcLink}
                              className="act-btn"
                              aria-label={t('oqc.overview.feed.spc_title')}
                              title={t('oqc.overview.feed.spc_title')}
                            >
                              <SpcIcon />
                            </Link>
                          ) : (
                            <span
                              className="act-btn"
                              style={{ opacity: 0.3, cursor: 'not-allowed' }}
                              aria-disabled="true"
                              title={t('oqc.overview.feed.spc_disabled')}
                            >
                              <SpcIcon />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

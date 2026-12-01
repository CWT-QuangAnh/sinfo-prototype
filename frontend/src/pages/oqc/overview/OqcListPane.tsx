import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useOqcLots } from '@/api/oqc/lots';
import { OqcLotFilter, OqcLotResult, OqcLotSummary } from '@/api/oqc/types';
import { useCustomerOptions } from '@/api/master/customers';
import { useOqcProductOptions } from '@/api/oqc/products';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { MonthPicker } from '@/components/common/MonthPicker';
import { DetailPager } from '@/components/common/DetailPager';
import IqcStatusChip from '@/components/iqc/IqcStatusChip';
import FilterField from '@/components/common/FilterField';
import { buildMonthOptions, monthToRange } from '../../iqc/overview/months';

const PAGE_SIZE = 20;
const DASH = '—';
// Filter-bar columns: uniform 260px fields (Khách hàng / Model / Mã linh kiện / Đánh giá / Tháng) + 110px Reset.
const FILTER_GRID = '260px 260px 260px 260px 260px 110px';

// "Đánh giá" filter values → filter.result. Glyph mirrors the ĐÁNH GIÁ chip (○ OK / ✕ NG / △ Sát NG);
// labels come from i18n oqc.result.*. Backend buckets: ok=status OK, ng=status NG, warn=warnCount>0.
const RESULT_VALUES: OqcLotResult[] = ['ok', 'ng', 'warn'];
const RESULT_GLYPH: Record<OqcLotResult, string> = { ok: '○', ng: '✕', warn: '△' };

/** `?result=` → a valid bucket; anything unknown falls back to 'all' (never a junk backend filter). */
function resultFromParam(raw: string | null): OqcLotResult | 'all' {
  return RESULT_VALUES.includes(raw as OqcLotResult) ? (raw as OqcLotResult) : 'all';
}

/** Resolve the selected month into the lot filter's from/to (omitted when the month can't resolve). */
function dateRange(month: string): Partial<OqcLotFilter> {
  const r = monthToRange(month);
  return r.from && r.to ? { from: r.from, to: r.to } : {};
}

/**
 * "Danh sách đo" — the OQC lots list pane of the overview. Owns its own filter + page state.
 * Customer/component searchable selects + a month picker feed the shipped GET /api/oqc/lots filters
 * (customerId/componentId/from/to). The month defaults to the CURRENT month, so the list opens scoped
 * to this month (pick another month to see older lots). The whole row deep-links to the phiếu (clicking
 * anywhere on it); the LOT NO stays a real link so keyboard focus and open-in-new-tab still work.
 */
export default function OqcListPane() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const months = useMemo(() => buildMonthOptions(), []);

  const [page, setPage] = useState(0);
  const [customer, setCustomer] = useState('all');
  // Seed the Model filter from a `?model=` deep-link (e.g. clicking Model on a phiếu). The pane is a
  // route leaf so a fresh navigation remounts it — reading the param once on mount is enough.
  const [model, setModel] = useState(searchParams.get('model') ?? 'all');
  const [partNo, setPartNo] = useState('all');
  // Seeded from `?result=` the same way Model is, so the wall's △ card can deep-link into the list
  // ALREADY narrowed to Đánh giá = Sát NG. Validated against RESULT_VALUES — an unknown param value
  // falls back to 'all' rather than sending a junk bucket to the backend.
  const [result, setResult] = useState<OqcLotResult | 'all'>(() =>
    resultFromParam(searchParams.get('result')),
  );

  // Unlike the wall's deep-link (which mounts this pane fresh), the KPI cards sit directly ABOVE this
  // pane on the same tab — the pane never remounts, so a mount-time seed alone would ignore the click.
  // Apply the param on every change, then strip it: it carries an arrival intent, not pane state, so a
  // manual Reset must not be undone by switching tabs and back.
  useEffect(() => {
    if (!searchParams.has('result')) return;
    setResult(resultFromParam(searchParams.get('result')));
    setPage(0);
    const next = new URLSearchParams(searchParams);
    next.delete('result');
    const search = next.toString();
    navigate({ search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
  }, [searchParams, location.hash, navigate]);
  const [month, setMonth] = useState(months[0].value);

  const { data: customers = [] } = useCustomerOptions();
  // "Mã linh kiện" options come from the oqc_products REGISTRY (every ACTIVE product), so the dropdown
  // lists the whole whitelist and shows componentCode — customerPartCode (no code==code duplicate). The
  // value is customerPartCode; the list filters lots by it (backend matches lot.part_no dash-insensitively).
  const { data: products = [] } = useOqcProductOptions();

  const customerOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('oqc.overview.filter.all') },
      ...customers.map((c) => ({ value: String(c.id), label: c.code })),
    ],
    [customers, t],
  );
  const productOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('oqc.overview.filter.all') },
      ...products.map((p) => ({
        value: p.customerPartCode,
        label: `${p.componentCode ?? p.customerPartCode} — ${p.customerPartCode}`,
      })),
    ],
    [products, t],
  );
  // "Model" options = the distinct non-blank models across the oqc_products registry (sorted). The value
  // is the raw model string; the backend matches it to the displayed Model column (registry-first).
  const modelOptions: SelectOption[] = useMemo(() => {
    const models = Array.from(
      new Set(products.map((p) => p.model?.trim()).filter((m): m is string => !!m)),
    ).sort((a, b) => a.localeCompare(b));
    return [
      { value: 'all', label: t('oqc.overview.filter.all') },
      ...models.map((m) => ({ value: m, label: m })),
    ];
  }, [products, t]);

  const filter: OqcLotFilter = useMemo(
    () => ({
      ...(customer !== 'all' ? { customerId: Number(customer) } : {}),
      ...(model !== 'all' ? { model } : {}),
      ...(partNo !== 'all' ? { partNo } : {}),
      // "Đánh giá" is server-side so pagination meta stays accurate (mirrors IQC): ok/ng by lot
      // status, Sát NG by warnCount.
      ...(result !== 'all' ? { result } : {}),
      ...dateRange(month),
    }),
    [customer, model, partNo, result, month],
  );

  const { data, isLoading } = useOqcLots(page, PAGE_SIZE, filter);
  const rows: OqcLotSummary[] = data?.items ?? [];
  const meta = data?.meta;

  const onFilter = (fn: () => void) => {
    fn();
    setPage(0);
  };
  const reset = () =>
    onFilter(() => {
      setCustomer('all');
      setModel('all');
      setPartNo('all');
      setResult('all');
      setMonth(months[0].value);
    });

  return (
    <section data-testid="oqc-pane-list">
      {/* Filter bar */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: FILTER_GRID }}>
          <FilterField label={t('oqc.overview.filter.customer')}>
            <SearchableSelect
              options={customerOptions}
              value={customer}
              onChange={(v) => onFilter(() => setCustomer(v))}
              searchPlaceholder={t('oqc.overview.filter.search_customer')}
              ariaLabel={t('oqc.overview.filter.customer')}
            />
          </FilterField>

          <FilterField label={t('oqc.overview.filter.model')}>
            <SearchableSelect
              options={modelOptions}
              value={model}
              onChange={(v) => onFilter(() => setModel(v))}
              searchPlaceholder={t('oqc.overview.filter.search_model')}
              ariaLabel={t('oqc.overview.filter.model')}
            />
          </FilterField>

          <FilterField label={t('oqc.overview.filter.component')}>
            <SearchableSelect
              options={productOptions}
              value={partNo}
              onChange={(v) => onFilter(() => setPartNo(v))}
              searchPlaceholder={t('oqc.overview.filter.search_component')}
              ariaLabel={t('oqc.overview.filter.component')}
            />
          </FilterField>

          <FilterField label={t('oqc.overview.filter.result')}>
            <select
              className="select w-full"
              aria-label={t('oqc.overview.filter.result')}
              value={result}
              onChange={(e) => onFilter(() => setResult(e.target.value as OqcLotResult | 'all'))}
            >
              <option value="all">{t('oqc.overview.filter.all')}</option>
              {RESULT_VALUES.map((r) => (
                <option key={r} value={r}>
                  {RESULT_GLYPH[r]} {t(`oqc.result.${r}`)}
                </option>
              ))}
            </select>
          </FilterField>

          <FilterField label={t('oqc.overview.filter.mode_month')}>
            <MonthPicker
              value={month}
              onChange={(v) => onFilter(() => setMonth(v))}
              currentValue={months[0].value}
              clearable={false}
              ariaLabel={t('oqc.overview.filter.mode_month')}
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
            {t('oqc.overview.tab.list')}
          </h2>
        </div>
        <div style={{ maxHeight: 560, overflow: 'auto' }}>
          <table className="detail" data-testid="oqc-list-table">
            <thead>
              <tr>
                <th className="num">{t('oqc.list.stt')}</th>
                <th>{t('oqc.list.lot_no')}</th>
                <th>{t('oqc.list.measure_date')}</th>
                <th>{t('oqc.list.model')}</th>
                <th>{t('oqc.list.component')}</th>
                <th>{t('oqc.list.customer')}</th>
                <th className="center">{t('oqc.list.warn')}</th>
                <th className="center">{t('oqc.list.status')}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('common.label.loading')}
                  </td>
                </tr>
              )}
              {!isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('oqc.list.empty')}
                  </td>
                </tr>
              )}
              {rows.map((r, i) => (
                <tr
                  key={r.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    // The LOT NO link handles its own click — only the rest of the row navigates here,
                    // so clicking the link doesn't fire a second (duplicate) navigation.
                    if ((e.target as HTMLElement).closest('a, button')) return;
                    navigate(`/oqc/phieu/${r.id}`);
                  }}
                >
                  <td className="num numeric" style={{ color: 'var(--muted)' }}>
                    {page * PAGE_SIZE + i + 1}
                  </td>
                  <td>
                    <Link
                      to={`/oqc/phieu/${r.id}`}
                      className="numeric font-semibold"
                      style={{ color: 'var(--accent)' }}
                    >
                      {r.lotNo}
                    </Link>
                  </td>
                  <td className="numeric">{r.inspectionDate ?? DASH}</td>
                  <td className="numeric">{r.modelNo ?? DASH}</td>
                  <td className="numeric">
                    {/* Mã linh kiện = registry component_code (bold); Mã phía KH = customer_part_code (sub) */}
                    {r.componentCode ?? DASH}
                    {r.customerPartNo && (
                      <div className="text-[11px]" style={{ color: 'var(--muted-2)' }}>
                        {r.customerPartNo}
                      </div>
                    )}
                  </td>
                  <td>{r.customerCode ?? DASH}</td>
                  {/* "Sát NG" — count of near-NG (△) items in the measured lot; em-dash when none. */}
                  <td
                    className="center numeric"
                    style={r.warnCount > 0 ? { color: 'var(--warn)', fontWeight: 600 } : { color: 'var(--muted)' }}
                  >
                    {r.warnCount > 0 ? r.warnCount : DASH}
                  </td>
                  <td className="center">
                    <IqcStatusChip status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {meta && (
          <DetailPager
            meta={meta}
            onPrev={() => setPage((p) => Math.max(0, p - 1))}
            onNext={() => setPage((p) => p + 1)}
          />
        )}
      </section>
    </section>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useIqcLots } from '@/api/iqc/lots';
import { IqcLotFilter, IqcLotResult, IqcLotSummary } from '@/api/iqc/types';
import { useSupplierOptions } from '@/api/master/suppliers';
import { useIqcComponentOptions } from '@/api/iqc/componentOptions';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { MonthPicker } from '@/components/common/MonthPicker';
import IqcResultChip from '@/components/iqc/IqcResultChip';
import { buildMonthOptions, monthToRange } from './months';

const PAGE_SIZE = 20;
// Filter-bar columns: uniform 260px fields (NCC / SKU / Loại / Đánh giá / Tháng) + a 110px Reset.
const FILTER_GRID = '260px 260px 260px 260px 260px 110px';

type LoaiFilter = 'all' | 'cav' | 'lot';

// "Đánh giá" filter values → filter.result. Glyph mirrors the ĐÁNH GIÁ chip (○ OK / ✕ NG / △ Sát NG);
// labels come from i18n iqc.result.*. Backend buckets: OK=status OK, NG=status NG, WARN=warnCount>0.
const RESULT_VALUES: IqcLotResult[] = ['ok', 'ng', 'warn'];
const RESULT_GLYPH: Record<IqcLotResult, string> = { ok: '○', ng: '✕', warn: '△' };

/**
 * `?ckResult=` — the deep-link that pre-selects "Đánh giá" (the wall's △ card links here with
 * `warn`). It seeds the filter ONCE and is then dropped from the URL: it carries an arrival intent,
 * not pane state, so a Reset must not be undone by simply switching tabs and back.
 */
const CK_RESULT_PARAM = 'ckResult';

function resultFromParam(raw: string | null): IqcLotResult | 'all' {
  return RESULT_VALUES.includes(raw as IqcLotResult) ? (raw as IqcLotResult) : 'all';
}

/** dd/mm/yyyy from an ISO `YYYY-MM-DD` date (no fabrication on bad input). */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/**
 * "Danh sách đo" — the measured-lot pane: one row per inspection sheet. NCC/SKU searchable selects,
 * native Tháng select, Reset, a server-paginated table, honest empty-state, the BE-2 "Loại" column
 * (inspection_mode) plus a server-side Loại filter (filter.type), and each row clicks through to
 * /iqc/phieu/:id. It is the screen's default tab and sits under the KPI strip, whose OK/NG/Sát NG
 * cards seed this pane's "Đánh giá" filter via `?ckResult=`.
 *
 * Month is controlled by the parent when `month`/`onMonthChange` are passed (the overview shares one
 * URL-backed month across the Checklist/Cav tabs so a chosen month carries across them); rendered
 * standalone (e.g. tests) it falls back to local state defaulting to the current month. The per-tab
 * NCC/SKU/Loại/page filters stay local to this pane.
 */
type Props = {
  month?: string;
  onMonthChange?: (m: string) => void;
};

export default function ChecklistPane({ month: monthProp, onMonthChange }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const months = useMemo(() => buildMonthOptions(), []);

  const [page, setPage] = useState(0);
  const [ncc, setNcc] = useState('all');
  const [sku, setSku] = useState('all');
  const [loai, setLoai] = useState<LoaiFilter>('all');
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const [result, setResult] = useState<IqcLotResult | 'all'>(() =>
    resultFromParam(searchParams.get(CK_RESULT_PARAM)),
  );
  const [localMonth, setLocalMonth] = useState(months[0].value);
  const month = monthProp ?? localMonth;
  const setMonth = onMonthChange ?? setLocalMonth;

  // Apply ckResult, then consume it. The useState initializer above only covers arriving from another
  // screen; the KPI strip now sits on THIS tab, so a card click lands the param on an already-mounted
  // pane — without applying it here the click would silently do nothing but strip the param. Navigate
  // (not setSearchParams) and pass the hash through: the active tab lives in the hash, and dropping it
  // snaps the screen back to the default tab.
  useEffect(() => {
    if (!searchParams.has(CK_RESULT_PARAM)) return;
    setResult(resultFromParam(searchParams.get(CK_RESULT_PARAM)));
    setPage(0); // a new filter starts at the first page, not wherever the old one was paged to
    const next = new URLSearchParams(searchParams);
    next.delete(CK_RESULT_PARAM);
    const search = next.toString();
    navigate({ search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
  }, [searchParams, location.hash, navigate]);

  const { data: suppliers = [] } = useSupplierOptions();
  const { data: components = [] } = useIqcComponentOptions();

  const supplierOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('iqc.overview.list.all') },
      // Value = supplierId (the server filters by it); label = supplier code, sorted by name.
      ...[...suppliers]
        .sort((a, b) => a.nameVi.localeCompare(b.nameVi))
        .map((s) => ({ value: String(s.id), label: s.code })),
    ],
    [suppliers, t],
  );

  // SKU options cascade by the selected NCC: pick a supplier and only its components remain (full
  // master, via each component's supplierId). "Tất cả" NCC → every component.
  const componentOptions: SelectOption[] = useMemo(() => {
    const list = ncc === 'all' ? components : components.filter((c) => String(c.supplierId) === ncc);
    return [
      { value: 'all', label: t('iqc.overview.list.all') },
      ...list.map((c) => ({ value: String(c.id), label: `${c.code} — ${c.nameVi}` })),
    ];
  }, [components, ncc, t]);

  // code → description (nameVi) for the table's muted sub-line — real master data or blank.
  const descByCode = useMemo(() => {
    const map = new Map<string, string>();
    components.forEach((c) => map.set(c.code, c.nameVi));
    return map;
  }, [components]);

  const filter: IqcLotFilter = useMemo(() => {
    const { from, to } = monthToRange(month);
    return {
      ...(ncc !== 'all' ? { supplierId: Number(ncc) } : {}),
      ...(sku !== 'all' ? { componentId: Number(sku) } : {}),
      // Loại is a server-side filter (inspection_mode) so pagination meta stays accurate — an empty
      // result yields zero pages, never the misleading "empty table + Trang 1/2" of a page-local filter.
      ...(loai === 'cav' ? { type: 'CAV' as const } : loai === 'lot' ? { type: 'LOTNO' as const } : {}),
      // "Đánh giá" is server-side too (same reason as Loại): OK/NG by lot status, Sát NG by warnCount.
      ...(result !== 'all' ? { result } : {}),
      ...(from && to ? { from, to } : {}),
    };
  }, [ncc, sku, loai, result, month]);

  const { data, isLoading } = useIqcLots(page, PAGE_SIZE, filter);
  const rows: IqcLotSummary[] = data?.items ?? [];
  const meta = data?.meta;

  // Any filter change (incl. Loại) must reset paging to the first page.
  const onFilter = (fn: () => void) => {
    fn();
    setPage(0);
  };

  const reset = () =>
    onFilter(() => {
      setNcc('all');
      setSku('all');
      setLoai('all');
      setResult('all');
      setMonth(months[0].value);
    });

  const typeLabel = (type: IqcLotSummary['type']): string => {
    switch (type) {
      case 'CAV':
        return t('iqc.overview.checklist.type_cav');
      case 'LOTNO':
        return t('iqc.overview.checklist.type_lot');
      default:
        return '—';
    }
  };

  const goToPhieu = (id: number) => navigate(`/iqc/phieu/${id}`);

  return (
    <section data-testid="iqc-pane-checklist">
      {/* Filter bar */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: FILTER_GRID }}>
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.list.ncc')}
            </label>
            <SearchableSelect
              options={supplierOptions}
              value={ncc}
              onChange={(v) =>
                onFilter(() => {
                  setNcc(v);
                  setSku('all'); // SKU is cascaded by NCC — drop a now-invalid component
                })
              }
              searchPlaceholder={t('iqc.overview.list.search_ncc')}
              ariaLabel={t('iqc.overview.list.ncc')}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.list.sku')}
            </label>
            <SearchableSelect
              options={componentOptions}
              value={sku}
              onChange={(v) => onFilter(() => setSku(v))}
              searchPlaceholder={t('iqc.overview.list.search_sku')}
              ariaLabel={t('iqc.overview.list.sku')}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.checklist.type')}
            </label>
            <select
              className="select w-full"
              aria-label={t('iqc.overview.checklist.type')}
              value={loai}
              onChange={(e) => onFilter(() => setLoai(e.target.value as LoaiFilter))}
            >
              <option value="all">{t('iqc.overview.list.all')}</option>
              <option value="cav">{t('iqc.overview.checklist.type_cav')}</option>
              <option value="lot">{t('iqc.overview.checklist.type_lot')}</option>
            </select>
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.checklist.col_result')}
            </label>
            <select
              className="select w-full"
              aria-label={t('iqc.overview.checklist.col_result')}
              value={result}
              onChange={(e) => onFilter(() => setResult(e.target.value as IqcLotResult | 'all'))}
            >
              <option value="all">{t('iqc.overview.list.all')}</option>
              {RESULT_VALUES.map((r) => (
                <option key={r} value={r}>
                  {RESULT_GLYPH[r]} {t(`iqc.result.${r}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.list.month')}
            </label>
            <MonthPicker
              value={month}
              onChange={(v) => onFilter(() => setMonth(v))}
              currentValue={months[0].value}
              clearable={false}
              ariaLabel={t('iqc.overview.list.month')}
            />
          </div>

          <button
            className="btn btn-ghost w-full justify-center"
            style={{ height: 38 }}
            onClick={reset}
          >
            {t('iqc.overview.list.reset')}
          </button>
        </div>
      </div>

      {/* Table */}
      <section className="panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between flex-wrap gap-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('iqc.overview.checklist.title')}
          </h2>
          <div
            className="flex items-center gap-1.5 text-xs"
            style={{ color: 'var(--muted)' }}
          >
            {t('iqc.overview.checklist.row_hint')}
          </div>
        </div>
        <div style={{ maxHeight: 560, overflow: 'auto' }}>
          <table className="detail" data-testid="iqc-checklist-table">
            <thead>
              <tr>
                <th className="num">{t('iqc.overview.checklist.col_no')}</th>
                <th>{t('iqc.overview.checklist.col_component')}</th>
                <th>{t('iqc.overview.list.ncc')}</th>
                <th className="center">{t('iqc.overview.checklist.col_type')}</th>
                <th>{t('iqc.overview.checklist.col_inspector')}</th>
                <th>{t('iqc.overview.checklist.col_date')}</th>
                <th className="center">{t('iqc.overview.checklist.col_warn')}</th>
                <th className="center">{t('iqc.overview.checklist.col_result')}</th>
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
                    {t('iqc.overview.checklist.empty')}
                  </td>
                </tr>
              )}
              {!isLoading &&
                rows.map((r, i) => (
                  <tr
                    key={r.id}
                    data-testid={`ck-row-${r.id}`}
                    role="link"
                    tabIndex={0}
                    style={{ cursor: 'pointer' }}
                    onClick={() => goToPhieu(r.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') goToPhieu(r.id);
                    }}
                  >
                    <td className="num numeric" style={{ color: 'var(--muted)' }}>
                      {page * PAGE_SIZE + i + 1}
                    </td>
                    <td>
                      <div className="numeric" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                        {r.componentCode}
                      </div>
                      <div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 2 }}>
                        {r.componentCode ? descByCode.get(r.componentCode) ?? '' : ''}
                      </div>
                    </td>
                    <td>{r.supplierCode}</td>
                    <td className="center">{typeLabel(r.type)}</td>
                    {/* "Người KT" — the report's inspector; em-dash when the source had none. */}
                    <td style={r.inspectorName ? undefined : { color: 'var(--muted)' }}>
                      {r.inspectorName || '—'}
                    </td>
                    <td className="numeric">{formatDate(r.inspectionDate)}</td>
                    {/* "Sát NG" — count of near-NG (warn) samples in the measured lot; em-dash when none. */}
                    <td className="center numeric" style={r.warnCount > 0 ? { color: 'var(--warn)', fontWeight: 600 } : { color: 'var(--muted)' }}>
                      {r.warnCount > 0 ? r.warnCount : '—'}
                    </td>
                    <td className="center">
                      <IqcResultChip
                        okCount={r.okCount}
                        ngCount={r.ngCount}
                        warnCount={r.warnCount}
                      />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {/* Pager — shown only when there are rows to page over (an empty result shows just the
            empty-state above, never a stranded "Trang 1/2"). Mirrors mockup detail-iqc.html #ck-prev/next. */}
        {meta && meta.totalElements > 0 && (
          <div
            className="px-4 py-3 flex items-center justify-between flex-wrap gap-2"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <span className="text-xs" data-testid="ck-pageinfo" style={{ color: 'var(--muted)' }}>
              {t('common.pagination.page', { current: meta.page + 1, total: meta.totalPages })}
              {' · '}
              {t('iqc.overview.checklist.page_count', {
                from: meta.page * meta.size + 1,
                to: meta.page * meta.size + meta.numberOfElements,
                total: meta.totalElements,
              })}
            </span>
            <div className="flex items-center gap-2">
              <button
                className="btn btn-ghost"
                disabled={meta.first}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                {'‹ '}
                {t('common.pagination.prev')}
              </button>
              <button
                className="btn btn-ghost"
                disabled={meta.last}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('common.pagination.next')}
                {' ›'}
              </button>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}

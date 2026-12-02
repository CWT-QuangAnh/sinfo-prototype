import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useIqcRecentDimensions } from '@/api/iqc/lots';
import type { RecentDimension } from '@/api/iqc/types';
import { useIqcComponentOptions } from '@/api/iqc/componentOptions';
import { useSupplierOptions } from '@/api/master/suppliers';
import { formatDate } from '@/components/common/verdictSymbol';
import { formatSpecRange } from '@/components/common/specRange';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { useResetWhenOutOfOptions } from '@/hooks/useResetWhenOutOfOptions';

/**
 * Live measurement feed — most-recent dimension readings from useIqcRecentDimensions.
 *
 * Filter bar (mockup parity, minus "Kết quả"): NCC / Mã linh kiện / Kích thước are client-side
 * filters over the loaded rows — the endpoint takes only `limit`, but the payload carries those
 * fields, so the mockup's filter bar is honoured honestly (same approach as OqcFeedPane). There is
 * no result column; the KÍCH THƯỚC cell shows "#code · name" with the spec range ("nominal ±tol")
 * on a second line, and GIÁ TRỊ ĐO carries the measured value only.
 *
 * Rendering rules (fail-loud — show real data when present, honest "—" otherwise):
 *   - NCC → supplierCode from the lot, or "—" when null
 *   - Thao tác → an icon link to /iqc/phieu/:iqcLotId, disabled (no link) when iqcLotId is null
 *   - componentCode null → "—"
 *   - spec range absent (visual/attribute dim) → the range line is omitted, never fabricated
 *   - inspectionDate is date-only, not time — rendered dd/mm/yyyy, no fabricated time
 */

const LIMIT = 30;
const COLS = 7;
// Filter-bar columns: uniform 260px fields (3 selects) + a 110px Reset, packed to the left.
const FILTER_GRID = '260px 260px 260px 110px';
const ALL = 'all';

/** Phiếu (document) icon — verbatim from mockup/detail-iqc.html (data-act="phieu"). */
function PhieuIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h8" />
      <path d="M8 9h1.5" />
    </svg>
  );
}

/** SPC (bar-chart) icon — verbatim from mockup/detail-iqc.html (data-act="spc"). */
function SpcIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 3v18h18" />
      <rect x="7" y="11" width="3" height="7" />
      <rect x="12" y="7" width="3" height="11" />
      <rect x="17" y="4" width="3" height="14" />
    </svg>
  );
}

/**
 * SPC deep-link for a row, or null when there's no SPC chart for it. SPC needs a numeric spec
 * (range present) AND the component PK to resolve `spcComponent`; visual/attribute dims have none.
 * Mirrors the wall IqcBlock deep-link: spcComponent + spcDim + spcRange, with spcLot pinned so the
 * code resolves against the right lot.
 */
function spcLinkFor(r: RecentDimension, hasSpec: boolean): string | null {
  if (!hasSpec || r.componentId == null || !r.dimensionCode) return null;
  const params = new URLSearchParams({
    spcComponent: String(r.componentId),
    spcDim: r.dimensionCode,
    spcRange: 'this_month',
  });
  if (r.iqcLotId != null) params.set('spcLot', String(r.iqcLotId));
  return `/iqc?${params.toString()}#spc`;
}

export default function FeedPane() {
  const { t } = useTranslation();
  const [ncc, setNcc] = useState(ALL);
  const [component, setComponent] = useState(ALL);
  const [dimension, setDimension] = useState(ALL);

  const { data: rows = [], isLoading } = useIqcRecentDimensions(LIMIT);
  const { data: components = [] } = useIqcComponentOptions();
  const { data: suppliers = [] } = useSupplierOptions();

  // code → nameVi for the component column — real master data or absent (null-safe).
  const nameByCode = useMemo(() => {
    const map = new Map<string, string>();
    components.forEach((c) => map.set(c.code, c.nameVi));
    return map;
  }, [components]);

  // NCC options list EVERY supplier in the system (master data), not just those present in the
  // loaded feed window — picking a supplier with no recent measurement yields an honest empty table.
  // Value = supplier code (the cascade matches components by supplierCode); label = display name,
  // sorted by name.
  const nccSuppliers = useMemo(
    () => [...suppliers].filter((s) => s.code).sort((a, b) => a.nameVi.localeCompare(b.nameVi)),
    [suppliers],
  );
  const nccValues = useMemo(() => nccSuppliers.map((s) => s.code), [nccSuppliers]);
  // Mã linh kiện options list EVERY component in the system (master data), cascaded by the selected
  // NCC: pick a supplier and only its components remain. Full master — not limited to the feed window.
  const componentsForNcc = useMemo(() => {
    const list = ncc === ALL ? components : components.filter((c) => c.supplierCode === ncc);
    return [...list].sort((a, b) => a.code.localeCompare(b.code));
  }, [components, ncc]);
  const componentValues = useMemo(() => componentsForNcc.map((c) => c.code), [componentsForNcc]);
  // Kích thước is component-specific: its options are the dimensions of the SELECTED component only
  // (empty until one is picked — the chooser stays disabled). Each carries name + unit for the label.
  const dimsForComponent = useMemo(() => {
    if (component === ALL) return [] as { code: string; name: string | null; unit: string | null }[];
    const seen = new Map<string, { code: string; name: string | null; unit: string | null }>();
    rows.forEach((r) => {
      if (r.componentCode === component && r.dimensionCode && !seen.has(r.dimensionCode)) {
        seen.set(r.dimensionCode, { code: r.dimensionCode, name: r.dimensionName, unit: r.unit });
      }
    });
    return [...seen.values()].sort((a, b) => a.code.localeCompare(b.code));
  }, [rows, component]);
  const dimensionValues = useMemo(() => dimsForComponent.map((d) => d.code), [dimsForComponent]);

  const nccOptions: SelectOption[] = useMemo(
    () => [
      { value: ALL, label: t('iqc.overview.list.all') },
      ...nccSuppliers.map((s) => ({ value: s.code, label: s.code })),
    ],
    [nccSuppliers, t],
  );
  const componentOptions: SelectOption[] = useMemo(
    () => [
      { value: ALL, label: t('iqc.overview.list.all') },
      ...componentsForNcc.map((c) => ({ value: c.code, label: c.nameVi ? `${c.code} — ${c.nameVi}` : c.code })),
    ],
    [componentsForNcc, t],
  );
  const dimensionOptions: SelectOption[] = useMemo(
    () => [
      { value: ALL, label: t('iqc.overview.list.all') },
      ...dimsForComponent.map((d) => ({
        value: d.code,
        label: `#${d.code}${d.name ? ` · ${d.name}` : ''}${d.unit ? ` (${d.unit})` : ''}`,
      })),
    ],
    [dimsForComponent, t],
  );

  // The feed window churns on every poll — snap a selection that left the loaded rows back to 'all'
  // so the chooser never renders blank over a silently-empty table.
  useResetWhenOutOfOptions(ncc, nccValues, () => setNcc(ALL));
  useResetWhenOutOfOptions(component, componentValues, () => setComponent(ALL));
  useResetWhenOutOfOptions(dimension, dimensionValues, () => setDimension(ALL));

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (ncc === ALL || r.supplierCode === ncc) &&
          (component === ALL || r.componentCode === component) &&
          (dimension === ALL || r.dimensionCode === dimension),
      ),
    [rows, ncc, component, dimension],
  );

  // Picking a different NCC re-scopes the Mã linh kiện list — drop any component (and its dimension)
  // that may not belong to the new supplier, so a stale code never keeps filtering silently.
  const onNccChange = (v: string) => {
    setNcc(v);
    setComponent(ALL);
    setDimension(ALL);
  };

  // Picking a different component invalidates any dimension selection (dimension codes are
  // component-specific) — snap it back to "Tất cả" so a stale code never keeps filtering silently.
  const onComponentChange = (v: string) => {
    setComponent(v);
    setDimension(ALL);
  };

  const reset = () => {
    setNcc(ALL);
    setComponent(ALL);
    setDimension(ALL);
  };

  return (
    <section data-testid="iqc-pane-feed">
      {/* Filter bar — NCC / Mã linh kiện / Kích thước (client-side); no "Kết quả" by design. */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: FILTER_GRID }}>
          <div>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('iqc.overview.feed.filter_ncc')}
            </label>
            <SearchableSelect
              options={nccOptions}
              value={ncc}
              onChange={onNccChange}
              searchPlaceholder={t('iqc.overview.feed.search_ncc')}
              ariaLabel={t('iqc.overview.feed.filter_ncc')}
            />
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('iqc.overview.feed.filter_component')}
            </label>
            <SearchableSelect
              options={componentOptions}
              value={component}
              onChange={onComponentChange}
              searchPlaceholder={t('iqc.overview.feed.search_component')}
              ariaLabel={t('iqc.overview.feed.filter_component')}
            />
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('iqc.overview.feed.filter_dimension')}
            </label>
            <SearchableSelect
              options={dimensionOptions}
              value={dimension}
              onChange={setDimension}
              disabled={component === ALL}
              searchPlaceholder={t('iqc.overview.feed.search_dimension')}
              ariaLabel={t('iqc.overview.feed.filter_dimension')}
            />
          </div>
          <button className="btn btn-ghost w-full justify-center" style={{ height: 38 }} onClick={reset}>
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
            {t('iqc.overview.feed.title')}{' '}
            <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 13 }}>
              {t('iqc.overview.feed.subtitle')}
            </span>
          </h2>
        </div>

        <div style={{ maxHeight: 600, overflow: 'auto' }}>
          <table className="detail" data-testid="iqc-feed-table">
            <thead>
              <tr>
                <th className="num">{t('iqc.overview.feed.col_stt')}</th>
                <th>{t('iqc.overview.feed.col_time')}</th>
                <th>{t('iqc.overview.feed.col_component')}</th>
                <th>{t('iqc.overview.feed.col_ncc')}</th>
                <th>{t('iqc.overview.feed.col_dimension')}</th>
                <th style={{ textAlign: 'right' }}>{t('iqc.overview.feed.col_value')}</th>
                <th className="center">{t('iqc.overview.feed.col_action')}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={COLS} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('common.label.loading')}
                  </td>
                </tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={COLS} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('iqc.overview.feed.empty')}
                  </td>
                </tr>
              )}
              {!isLoading &&
                filtered.map((r, i) => {
                  const nameVi = r.componentCode ? nameByCode.get(r.componentCode) ?? null : null;
                  const range = formatSpecRange(r.nominal, r.toleranceMin, r.toleranceMax);
                  const spcLink = spcLinkFor(r, range != null);

                  return (
                    <tr key={`${r.dimensionCode}-${r.inspectionDate}-${i}`} data-testid={`fd-row-${i}`}>
                      <td className="num numeric" style={{ color: 'var(--muted)' }}>
                        {i + 1}
                      </td>
                      {/* inspectionDate is date-only — render dd/mm/yyyy, no fabricated time */}
                      <td className="numeric">{formatDate(r.inspectionDate)}</td>
                      <td>
                        <div className="numeric" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                          {r.componentCode ?? '—'}
                        </div>
                        {nameVi && (
                          <div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 2 }}>
                            {nameVi}
                          </div>
                        )}
                      </td>
                      {/* NCC: the lot's supplier code → honest em-dash when absent */}
                      <td style={{ color: 'var(--muted)' }}>
                        {r.supplierCode ?? '—'}
                      </td>
                      {/* KÍCH THƯỚC: "#code · name" with the "nominal ±tol" range on a second line
                          (omitted entirely when the dimension has no numeric spec). */}
                      <td data-testid={`fd-dim-${i}`}>
                        <div>
                          <span className="numeric" style={{ color: 'var(--muted-2)' }}>
                            #{r.dimensionCode}
                          </span>
                          {r.dimensionName ? ` · ${r.dimensionName}` : ''}
                        </div>
                        {range && (
                          <div
                            className="numeric"
                            style={{ color: 'var(--muted)', fontSize: 11, marginTop: 2 }}
                          >
                            {range}
                          </div>
                        )}
                      </td>
                      <td className="numeric" data-testid={`fd-val-${i}`} style={{ textAlign: 'right' }}>
                        {r.value}
                      </td>
                      {/* Thao tác: two icons (mockup parity) — phiếu (→ phiếu by lot id) and SPC
                          (→ SPC chart deep-link). Each is disabled (no link) when unavailable:
                          phiếu when the row has no lot, SPC when the dimension has no chart. */}
                      <td className="center">
                        <div className="flex items-center justify-center gap-1.5">
                          {r.iqcLotId != null ? (
                            <Link
                              to={`/iqc/phieu/${r.iqcLotId}`}
                              className="act-btn"
                              aria-label={t('iqc.overview.feed.view_title')}
                              title={t('iqc.overview.feed.view_title')}
                            >
                              <PhieuIcon />
                            </Link>
                          ) : (
                            <span
                              className="act-btn"
                              style={{ opacity: 0.3, cursor: 'not-allowed' }}
                              aria-disabled="true"
                              title={t('iqc.overview.feed.view_disabled')}
                            >
                              <PhieuIcon />
                            </span>
                          )}
                          {spcLink ? (
                            <Link
                              to={spcLink}
                              className="act-btn"
                              aria-label={t('iqc.overview.feed.spc_title')}
                              title={t('iqc.overview.feed.spc_title')}
                            >
                              <SpcIcon />
                            </Link>
                          ) : (
                            <span
                              className="act-btn"
                              style={{ opacity: 0.3, cursor: 'not-allowed' }}
                              aria-disabled="true"
                              title={t('iqc.overview.feed.spc_disabled')}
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

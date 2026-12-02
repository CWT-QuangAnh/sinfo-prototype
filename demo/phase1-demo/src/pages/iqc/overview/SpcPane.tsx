import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RangePreset, parseRangePreset } from '@/pages/spc/rangePreset';
import { useIqcComponentOptions } from '@/api/iqc/componentOptions';
import { useIqcSpcTrend } from '@/api/iqc/spcTrend';
import { useIqcSpcDimensions, SpcDimension } from '@/api/iqc/spcDimensions';
import { useIqcSpcCavities } from '@/api/iqc/spcCavities';
import { useIqcTrend, MeasurementTrend } from '@/api/iqc/trend';
import { Side } from '@/api/iqc/pair';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import SampleRunChart from '@/components/charts/SampleRunChart';
import { RunSample, decimalsOf } from '@/components/charts/options/sampleRun';
import CpkTrendChart from '@/components/charts/CpkTrendChart';
import SpcHistogramChart from '@/components/charts/SpcHistogramChart';
import SpcStatCard from '@/components/common/SpcStatCard';
import { evaluateValue } from '@/components/common/specVerdict';

/** Format a nullable number with fixed decimals; returns "—" when absent. */
function fmt(v: number | null | undefined, decimals: number): string {
  return v != null ? v.toFixed(decimals) : '—';
}

/**
 * Build a tolerance string for the nominal chip.
 * Uses compact `±x` only when both sides are equal; otherwise renders the
 * honest two-sided form `+hi / −lo` to avoid implying symmetry that isn't there.
 * Returns an empty string when nominal or either tolerance bound is absent.
 */
function tolStr(block: SpcDimension): string {
  const { nominal, toleranceMin, toleranceMax } = block;
  if (nominal == null || toleranceMin == null || toleranceMax == null) return '';
  const hi = toleranceMax - nominal;
  const lo = nominal - toleranceMin;
  if (Math.abs(hi - lo) < 1e-9) return `±${fmt(hi, 3)}`;
  return `+${fmt(hi, 3)} / −${fmt(lo, 3)}`;
}

/**
 * Spec chips row — only renders values present in the payload.
 * Mục (item) and Dụng cụ KT (tool) are NOT in DimensionBlock → always "—".
 */
function SpecChips({ block, t }: { block: SpcDimension; t: (k: string) => string }) {
  const unit = block.unit ? ` ${block.unit}` : '';
  const tol = tolStr(block);

  return (
    <div
      data-testid="spec-chips-row"
      className="mt-3 flex items-center gap-3 text-xs flex-wrap"
      style={{ color: 'var(--muted)' }}
    >
      <span>{t('iqc.overview.spc.spec_label')}</span>
      <span className="chip chip-cyan">
        {t('iqc.overview.spc.spec_usl')}{' '}
        <span className="numeric ml-1">{fmt(block.toleranceMax, 3)}{unit}</span>
      </span>
      <span
        className="chip"
        style={{
          background: 'rgba(148,163,184,0.10)',
          border: '1px solid rgba(148,163,184,0.3)',
          color: 'var(--text)',
        }}
      >
        {t('iqc.overview.spc.spec_nominal')}{' '}
        <span className="numeric ml-1">{fmt(block.nominal, 3)}{unit}</span>
        {tol && (
          <span style={{ color: 'var(--muted)', marginLeft: 4 }}>{tol}</span>
        )}
      </span>
      <span className="chip chip-cyan">
        {t('iqc.overview.spc.spec_lsl')}{' '}
        <span className="numeric ml-1">{fmt(block.toleranceMin, 3)}{unit}</span>
      </span>
      {/* Mục and tool are not in the payload — honest em-dash, not fabricated. */}
      <span className="ml-3">
        {t('iqc.overview.spc.spec_item')}:{' '}
        <span style={{ color: 'var(--text)' }}>—</span>
      </span>
      <span>
        {t('iqc.overview.spc.spec_tool')}:{' '}
        <span style={{ color: 'var(--text)' }}>—</span>
      </span>
    </div>
  );
}

const PRESET_MONTHS: Record<'3m' | '6m' | '12m', number> = { '3m': 3, '6m': 6, '12m': 12 };

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Format an ISO date ("2026-05-19") as a compact "d/m" axis label ("19/5"). */
function dmLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return m && d ? `${+d}/${+m}/${y.slice(2)}` : iso;
}

/** Resolve a preset (or the custom inputs) to the {from,to} the trend endpoints expect. */
function computeRange(
  preset: RangePreset,
  customFrom: string,
  customTo: string,
): { from?: string; to?: string } {
  if (preset === 'all') return {};
  if (preset === 'custom') {
    return { from: customFrom || undefined, to: customTo || undefined };
  }
  const today = new Date();
  if (preset === 'this_month') {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: isoDate(first), to: isoDate(today) };
  }
  const from = new Date();
  from.setMonth(from.getMonth() - PRESET_MONTHS[preset]);
  return { from: isoDate(from), to: isoDate(today) };
}

/**
 * Flatten the per-lot/per-sample trend into one point per measurement, oldest→newest, for the run chart.
 *
 * "Sát NG" (△) is resolved per **(lot × CAV)**, not per lot: one CAV is measured several times (nhiều
 * STT) inside a lot, so the △ belongs to the cavity that ran near the limit — flagging the whole lot
 * would paint every other cavity orange too. A LOTNO-mode component has cavityNo 0, so the group
 * degenerates to the lot, which is the wanted behaviour there. The verdict is recomputed here from
 * the GRADED window (`specVerdict.ts`, mirror of the backend's SpecVerdictEvaluator) instead of the
 * lot-level `lot.warn` flag, which has no cavity dimension to offer.
 */
function flattenSamples(
  trend: MeasurementTrend | undefined,
  lsl: number | null,
  usl: number | null,
): RunSample[] {
  if (!trend) return [];
  const lots = [...trend.lots].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const out: RunSample[] = [];
  const warnGroups = new Set<string>();
  for (const lot of lots) {
    const dm = dmLabel(lot.date);
    for (const pt of [...lot.points].sort((a, b) => a.seq - b.seq)) {
      for (const c of [...pt.cavities].sort((a, b) => a.cavityNo - b.cavityNo)) {
        // The sample's OWN lot, not the series lot: one IQC lot row covers a whole ngày KT, so its
        // lotNo joins every lot measured that day — grouping on it would spread one lot's △ across
        // all the others inspected the same day. Fall back only when the sample carries none: the
        // day-level lot still separates the DAYS, whereas a null key would merge every day into one.
        // That fallback is fine to group by but must never be SHOWN, hence `lotLabel` stays own-only:
        // some workbooks leave the LOT NO column empty, and naming the wrong lot is worse than silence.
        const lotNo = c.lotNo || lot.lotNo;
        const v = evaluateValue(c.value, lsl, usl);
        if (v === 'WARN') warnGroups.add(`${lotNo}#${c.cavityNo}`);
        out.push({
          label: `${dm} #${pt.seq}`,
          value: c.value,
          lotNo,
          lotLabel: c.lotNo,
          dateLabel: dm,
          seq: pt.seq,
          cav: c.cavityNo,
          isOk: c.isOk, // NG stays the backend verdict — unchanged by this feature
          isWarn: false,
        });
      }
    }
  }
  return out.map((s) =>
    warnGroups.has(`${s.lotNo}#${s.cav}`) ? { ...s, isWarn: true } : s,
  );
}

/**
 * SPC overview pane — self-contained selectors (component → dimension; lot is the newest auto-picked),
 * capability stats + histogram from the backend endpoint.
 * Multi-lot X̄-chart and Cpk-over-time are OUT OF SCOPE (need cross-lot data):
 * those panels render an honest empty-state instead of fabricated series.
 */
export default function SpcPane() {
  const { t } = useTranslation();

  // Deep-link params from the lot-detail matrix's "Xem SPC" trigger. Read ONCE as initial state so
  // the user can still freely re-select afterwards (changing the component clears the lot override).
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  // The phiếu this SPC view was opened from (present only on the deep-link). Kept from the URL — not
  // `lotOverride`, which clears on re-select — so the "back to phiếu" affordance survives re-selection.
  const originLotId = searchParams.get('spcLot');

  // "Xem phiếu đo" always navigates forward to this lot's phiếu detail — a predictable view action
  // (not a history-back), so it lands on the phiếu regardless of how SPC was reached.
  const viewPhieu = () => navigate(`/iqc/phieu/${originLotId}`);

  /* ── 1. Component selector ── */
  const { data: components = [] } = useIqcComponentOptions();
  const componentOptions: SelectOption[] = useMemo(
    () =>
      components.map((c) => ({ value: String(c.id), label: `${c.code} — ${c.nameVi}` })),
    [components],
  );
  const firstComponentId = components[0] ? String(components[0].id) : '';
  const [componentId, setComponentId] = useState(() => searchParams.get('spcComponent') ?? '');
  const effectiveComponentId = componentId || firstComponentId;
  const componentIdNum = effectiveComponentId ? Number(effectiveComponentId) : null;

  /* ── 2. Selectable dimensions — ALL positions measured for the component, across every lot
     (not just the newest lot's). ── */
  const { data: dims = [] } = useIqcSpcDimensions(componentIdNum);
  const [dimCode, setDimCode] = useState(() => searchParams.get('spcDim') ?? '');
  const block = dims.find((d) => d.dimensionCode === dimCode) ?? dims[0] ?? null;
  /** Min/Max side — only meaningful for pair positions; reset to Max when the position changes. */
  const [side, setSide] = useState<Side>('max');
  const pairSelected = block?.pair ?? false;

  /* ── 3. CAV filter — narrows every chart below to one cavity of the mã linh kiện; "all" = every
     cavity (default). Component-scoped, so it persists across dimension changes (the same cavity is
     meaningful for any position); it only resets when the component changes or on Reload. Disabled for
     LOTNO-mode components, which have no per-cavity samples. ── */
  const { data: cavities = [] } = useIqcSpcCavities(componentIdNum);
  const [cav, setCav] = useState<number | 'all'>(() => {
    const raw = searchParams.get('spcCav');
    return raw && Number.isFinite(Number(raw)) ? Number(raw) : 'all';
  });
  const cavNum = cav === 'all' ? null : cav;

  /* ── 4. Time-range (feeds every chart so they all track the selected period) ── */
  const [rangePreset, setRangePreset] = useState<RangePreset>(() =>
    parseRangePreset(searchParams.get('spcRange')),
  );
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const range = useMemo(
    () => computeRange(rangePreset, customFrom, customTo),
    [rangePreset, customFrom, customTo],
  );

  // X̄ run chart — one point per measurement (per-sample), from the trend endpoint (cav/seq metadata).
  const { data: trend } = useIqcTrend(componentIdNum, block?.drawingDimId ?? null, 30, range, side, cavNum);

  // Cpk-over-time (per-lot) + aggregate KPI/histogram over the whole range — both from spc-trend so
  // the histogram and capability cards update with the range, not stick to a single lot.
  const { data: spcTrend } = useIqcSpcTrend(componentIdNum, block?.drawingDimId ?? null, 30, range, side, cavNum);
  // EVERY spec value on this pane — the chips, the histogram guide lines, the run-chart limits — must
  // be the window the charted lots were actually graded by (V70), not the component master the
  // dropdown carries. The two agree until a workbook supersedes the drawing; after that, master would
  // caption a 22.51~22.61 chart with a 17.51~27.61 spec. Nominal stays master's: it is the drawing
  // target, not a graded bound.
  const specBlock = useMemo(
    () => (block && spcTrend
      ? { ...block, toleranceMin: spcTrend.lsl, toleranceMax: spcTrend.usl }
      : block),
    [block, spcTrend],
  );
  // Graded AFTER specBlock: the △ per (lot × CAV) must use the same window the spec lines are drawn
  // from, otherwise a point could sit outside the chart's LSL/USL yet read as merely "Sát NG".
  const runSamples = useMemo(
    () => flattenSamples(trend, specBlock?.toleranceMin ?? null, specBlock?.toleranceMax ?? null),
    [trend, specBlock],
  );
  const hasRun = runSamples.length > 0;
  // Round the run chart to the measured values' own precision (not the spec's) so a 3-dp reading like
  // 0.052 isn't shown as 0.05 when the spec (e.g. 0.200/0.000) only carries 2 decimals.
  const runDec = useMemo(() => decimalsOf(...runSamples.map((s) => s.value)), [runSamples]);
  const cpkPoints = spcTrend?.points ?? [];
  const cpkLabels = cpkPoints.map((p) => dmLabel(p.date));
  const cpkVals = cpkPoints.map((p) => p.cpk);
  const cpkLots = cpkPoints.map((p) => p.lotNo);
  const hasCpk = cpkPoints.length > 0;
  const overall = spcTrend?.overall;
  const hasOverall = !!overall && overall.n > 0;

  /* ── Early empty-states ── */
  if (components.length === 0) {
    return (
      <section data-testid="iqc-pane-spc">
        <div className="panel p-6 text-sm" style={{ color: 'var(--muted)' }}>
          {t('iqc.overview.spc.no_components')}
        </div>
      </section>
    );
  }

  return (
    <section data-testid="iqc-pane-spc">
      {/* Back to the originating phiếu — only when opened from a lot's matrix (spcLot in the URL).
          The breadcrumb otherwise only points to the dashboard/IQC, leaving no way back to that lot. */}
      {originLotId && (
        <button
          type="button"
          onClick={viewPhieu}
          className="btn btn-ghost mb-4"
          data-testid="spc-back-to-phieu"
        >
          ↗ {t('iqc.overview.spc.back_to_phieu')}
        </button>
      )}

      {/* ── Filter bar ── */}
      <div className="panel p-4 mb-6">
        <div
          className="grid gap-3 items-end"
          style={{ gridTemplateColumns: '260px 260px 150px 220px 110px' }}
        >
          {/* Component */}
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.spc.label_component')}
            </label>
            <SearchableSelect
              options={componentOptions}
              value={effectiveComponentId}
              onChange={(v) => {
                setComponentId(v);
                setDimCode('');
                setSide('max');
                setCav('all'); // cavity set differs per component — a stale #n could match nothing
              }}
              searchPlaceholder={t('iqc.overview.list.search_sku')}
              ariaLabel={t('iqc.overview.spc.label_component')}
            />
          </div>

          {/* Dimension */}
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.spc.label_dimension')}
            </label>
            <select
              className="select w-full"
              aria-label={t('iqc.overview.spc.label_dimension')}
              value={dimCode || (dims[0]?.dimensionCode ?? '')}
              onChange={(e) => {
                setDimCode(e.target.value);
                setSide('max');
              }}
            >
              {dims.map((d) => (
                <option key={d.dimensionCode} value={d.dimensionCode}>
                  {d.dimensionName
                    ? `${d.dimensionCode} — ${d.dimensionName}${d.unit ? ` (${d.unit})` : ''}`
                    : d.dimensionCode}
                </option>
              ))}
            </select>
          </div>

          {/* CAV — narrows every chart below to one cavity's measurements; "Tất cả" = all cavities.
              Disabled for LOTNO-mode components (no per-cavity samples → empty list). */}
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.spc.label_cav')}
            </label>
            <select
              className="select w-full"
              aria-label={t('iqc.overview.spc.label_cav')}
              value={cav === 'all' ? 'all' : String(cav)}
              disabled={cavities.length === 0}
              onChange={(e) => setCav(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">{t('iqc.overview.spc.cav_all')}</option>
              {cavities.map((c) => (
                <option key={c} value={c}>
                  #{c}
                </option>
              ))}
            </select>
          </div>

          {/* Time range — preset for the common case; "custom" reveals the two date inputs below.
              Only the trend charts honour the range; the histogram/stats stay on the single lot. */}
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('common.spcRange.label')}
            </label>
            <select
              className="select w-full"
              aria-label={t('common.spcRange.label')}
              value={rangePreset}
              onChange={(e) => setRangePreset(e.target.value as RangePreset)}
            >
              <option value="all">{t('common.spcRange.all')}</option>
              <option value="this_month">{t('common.spcRange.this_month')}</option>
              <option value="3m">{t('common.spcRange.m3')}</option>
              <option value="6m">{t('common.spcRange.m6')}</option>
              <option value="12m">{t('common.spcRange.m12')}</option>
              <option value="custom">{t('common.spcRange.custom')}</option>
            </select>
          </div>

          {/* Reload (clears selector overrides → re-defaults) */}
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              &nbsp;
            </label>
            <button
              className="btn btn-ghost w-full justify-center"
              style={{ height: 38 }}
              onClick={() => {
                setComponentId('');
                setDimCode('');
                setRangePreset('all');
                setCustomFrom('');
                setCustomTo('');
                setSide('max');
                setCav('all');
              }}
            >
              ↻ {t('common.button.refresh')}
            </button>
          </div>
        </div>

        {/* Custom date range — only when the "Tùy chọn" preset is picked. */}
        {rangePreset === 'custom' && (
          <div className="grid gap-3 items-end mt-3" style={{ gridTemplateColumns: '260px 260px' }}>
            <div>
              <label
                className="text-xs uppercase tracking-wider block mb-1"
                style={{ color: 'var(--muted)' }}
              >
                {t('common.spcRange.from')}
              </label>
              <input
                type="date"
                className="select w-full"
                aria-label={t('common.spcRange.from')}
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </div>
            <div>
              <label
                className="text-xs uppercase tracking-wider block mb-1"
                style={{ color: 'var(--muted)' }}
              >
                {t('common.spcRange.to')}
              </label>
              <input
                type="date"
                className="select w-full"
                aria-label={t('common.spcRange.to')}
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </div>
            <div />
          </div>
        )}

        {/* Spec chips — only when a block is resolved */}
        {specBlock && <SpecChips block={specBlock} t={t} />}

        {/* The customer can tighten a drawing mid-history, so the lots on these charts may have been
            graded by different windows — the Cpk line then tracks a moving target and the spec chips
            above describe only the newest lots. Say so rather than let the reader assume one spec. */}
        {spcTrend?.specVaries && (
          <div
            data-testid="spec-varies-warning"
            className="mt-2 text-xs px-3 py-2 rounded"
            style={{
              background: 'rgba(217,119,6,0.12)',
              border: '1px solid rgba(217,119,6,0.35)',
              color: 'var(--text)',
            }}
          >
            {t('iqc.overview.spc.spec_varies')}
          </div>
        )}

        {/* Min/Max side toggle — only for pair positions */}
        {block && pairSelected && (
          <div className="mt-3 flex items-center gap-2 text-xs" data-testid="spc-side-toggle">
            <span style={{ color: 'var(--muted)' }}>{t('iqc.overview.spc.side_label')}</span>
            <div className="inline-flex rounded overflow-hidden" style={{ border: '1px solid var(--border)' }}>
              {(['min', 'max'] as Side[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={side === s}
                  className="px-3 py-1"
                  style={
                    side === s
                      ? { background: 'var(--accent)', color: '#0b0f17' }
                      : { background: 'transparent', color: 'var(--text)' }
                  }
                  onClick={() => setSide(s)}
                >
                  {t(s === 'min' ? 'iqc.overview.spc.side_min' : 'iqc.overview.spc.side_max')}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── No-numeric-dimensions guard ── */}
      {componentIdNum && dims.length === 0 && (
        <div className="panel p-6 text-sm mb-6" style={{ color: 'var(--muted)' }}>
          {t('iqc.overview.spc.no_numeric_dims')}
        </div>
      )}

      {/* ── KPI stat cards — aggregate over the selected range ── */}
      {hasOverall && overall && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          <SpcStatCard label={t('iqc.overview.spc.stat_mean')} value={fmt(overall.mean, 3)} />
          <SpcStatCard label={t('iqc.overview.spc.stat_sd')} value={fmt(overall.stdDev, 3)} />
          <SpcStatCard
            label={t('iqc.overview.spc.stat_cp')}
            value={fmt(overall.cp, 2)}
            extraClass="stat-card-yellow"
            hint={overall.cp == null ? t('common.spc.no_variation') : undefined}
          />
          <SpcStatCard
            label={t('iqc.overview.spc.stat_cpk')}
            value={fmt(overall.cpk, 2)}
            extraClass="stat-card-green"
            hint={overall.cpk == null ? t('common.spc.no_variation') : t('iqc.overview.spc.stat_cpk_hint')}
          />
        </div>
      )}

      {/* ── Chart panels ── (rendered whenever a numeric dimension is selected; each shows its own
            empty-state when its data is absent for the chosen range) */}
      {block && (
        <div className="grid grid-cols-2 gap-6 mb-6">
          {/* Histogram — bins from backend over all in-range samples, never recomputed */}
          <section className="panel p-4">
            <div className="flex items-center justify-between mb-3">
              <h3
                className="text-sm font-semibold uppercase tracking-wider"
                style={{ color: 'var(--muted)' }}
              >
                {t('iqc.overview.spc.histogram_title')}
              </h3>
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {t('iqc.overview.spc.n_samples', { n: overall?.n ?? 0 })}
              </span>
            </div>
            {overall && overall.histogram.length > 0 ? (
              <SpcHistogramChart
                data={{
                  bins: overall.histogram,
                  nominal: block.nominal,
                  usl: specBlock?.toleranceMax ?? null,
                  lsl: specBlock?.toleranceMin ?? null,
                  unit: block.unit,
                  n: overall.n,
                  mean: overall.mean,
                  stdDev: overall.stdDev,
                }}
              />
            ) : (
              <div className="text-sm" style={{ color: 'var(--muted)' }}>
                {t('iqc.overview.spc.no_spc_data')}
              </div>
            )}
          </section>

          {/* X̄ run chart — one point per measurement (per-sample), across the dimension's history. */}
          <section className="panel p-4" data-testid="iqc-spc-xbar">
            <div className="flex items-center justify-between mb-3">
              <h3
                className="text-sm font-semibold uppercase tracking-wider"
                style={{ color: 'var(--muted)' }}
              >
                {t('iqc.overview.spc.xbar_title')}
              </h3>
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {t('iqc.overview.spc.n_samples', { n: runSamples.length })}
              </span>
            </div>
            {hasRun && block ? (
              <SampleRunChart
                data={{
                  samples: runSamples,
                  nominal: block.nominal ?? null,
                  usl: specBlock?.toleranceMax ?? null,
                  lsl: specBlock?.toleranceMin ?? null,
                  unit: block.unit,
                  dec: runDec,
                  // IQC: △/NG is resolved per (lot × CAV) — points coloured and joined within their
                  // own cavity (cam = Sát NG, đỏ = NG), skipping the other cavities in between.
                  warnMode: 'group',
                }}
              />
            ) : (
              <div className="text-sm" style={{ color: 'var(--muted)' }}>
                {t('iqc.overview.spc.no_spc_data')}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Cpk over time — per-lot Cpk across the dimension's history. */}
      {block && (
        <section className="panel p-4" data-testid="iqc-spc-cpk-trend">
          <div className="flex items-center justify-between mb-3">
            <h3
              className="text-sm font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.spc.cpk_title')}
            </h3>
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              {t('iqc.overview.spc.n_lots', { n: cpkPoints.length })}
            </span>
          </div>
          {hasCpk ? (
            <CpkTrendChart data={{ labels: cpkLabels, cpks: cpkVals, lotNos: cpkLots }} />
          ) : (
            <div className="text-sm" style={{ color: 'var(--muted)' }}>
              {t('iqc.overview.spc.no_spc_data')}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RangePreset, parseRangePreset } from '@/pages/spc/rangePreset';
import { useOqcComponentOptions } from '@/api/oqc/components';
import {
  useOqcSpc,
  useOqcSpcDimensions,
  useOqcSpcSeries,
  OqcSpcDimension,
} from '@/api/oqc/spc';
import { useOqcTrend, MeasurementTrend } from '@/api/oqc/trend';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import SpcHistogramChart from '@/components/charts/SpcHistogramChart';
import CpkTrendChart from '@/components/charts/CpkTrendChart';
import SampleRunChart from '@/components/charts/SampleRunChart';
import { RunSample } from '@/components/charts/options/sampleRun';
import SpcStatCard from '@/components/common/SpcStatCard';

/** Fixed-decimal format; em-dash when absent. */
function fmt(v: number | null | undefined, decimals: number): string {
  return v != null ? v.toFixed(decimals) : '—';
}

/** One signed deviation from the nominal, with the same minus glyph the LSL/USL chips use. */
function dev(v: number): string {
  return v < 0 ? `−${fmt(-v, 3)}` : `+${fmt(v, 3)}`;
}

/** Symmetric `±x` when the two deviations mirror, else both of them signed. Both may be NEGATIVE: a
 *  same-sign pair like "8.568 -0.03/-0.15" puts the whole acceptance band BELOW the drawing nominal
 *  (standard shaft/gear practice — see migration V72), and the old `+${hi}` form rendered that as
 *  "+-0.030", which reads as a typo. */
function tolStr(d: OqcSpcDimension): string {
  const { nominal, toleranceMin, toleranceMax } = d;
  if (nominal == null || toleranceMin == null || toleranceMax == null) return '';
  const upper = toleranceMax - nominal;
  const lower = toleranceMin - nominal;
  if (Math.abs(upper + lower) < 1e-9) return `±${fmt(Math.abs(upper), 3)}`;
  return `${dev(upper)} / ${dev(lower)}`;
}

const PRESET_MONTHS: Record<'3m' | '6m' | '12m', number> = { '3m': 3, '6m': 6, '12m': 12 };
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Resolve a preset (or the custom inputs) to the {from,to} the SPC endpoints expect. */
function computeRange(preset: RangePreset, customFrom: string, customTo: string): { from?: string; to?: string } {
  if (preset === 'all') return {};
  if (preset === 'custom') return { from: customFrom || undefined, to: customTo || undefined };
  const today = new Date();
  if (preset === 'this_month') {
    return { from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: isoDate(today) };
  }
  const from = new Date();
  from.setMonth(from.getMonth() - PRESET_MONTHS[preset]);
  return { from: isoDate(from), to: isoDate(today) };
}

/** "d/m" from an ISO `YYYY-MM-DD` date (mirrors IQC SpcPane). */
function dmLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return m && d ? `${+d}/${+m}/${y.slice(2)}` : iso;
}

/** Flatten the per-lot/per-sample trend into one point per MEASUREMENT, oldest→newest, for the X̄
 *  run chart — same shape as IQC, so the OQC X̄ chart plots individual readings, not per-lot means. */
function flattenSamples(trend: MeasurementTrend | undefined): RunSample[] {
  if (!trend) return [];
  const lots = [...trend.lots].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const out: RunSample[] = [];
  for (const lot of lots) {
    const dm = dmLabel(lot.date);
    for (const pt of [...lot.points].sort((a, b) => a.seq - b.seq)) {
      for (const c of [...pt.cavities].sort((a, b) => a.cavityNo - b.cavityNo)) {
        out.push({
          label: `${dm} #${pt.seq}`,
          value: c.value,
          lotNo: lot.lotNo,
          // Safe to show: an oqc_lot IS one lot (unlike IQC, whose lot row spans a whole ngày KT).
          lotLabel: lot.lotNo,
          dateLabel: dm,
          seq: pt.seq,
          cav: c.cavityNo,
          isOk: c.isOk,
          isWarn: lot.warn ?? false,
        });
      }
    }
  }
  return out;
}

function SpecChips({ d, t }: { d: OqcSpcDimension; t: (k: string) => string }) {
  const unit = d.unit ? ` ${d.unit}` : '';
  const tol = tolStr(d);
  return (
    <div data-testid="spec-chips-row" className="mt-3 flex items-center gap-3 text-xs flex-wrap" style={{ color: 'var(--muted)' }}>
      <span>{t('oqc.overview.spc.spec_label')}</span>
      <span className="chip chip-cyan">
        {t('oqc.overview.spc.spec_usl')} <span className="numeric ml-1">{fmt(d.toleranceMax, 3)}{unit}</span>
      </span>
      <span className="chip" style={{ background: 'rgba(148,163,184,0.10)', border: '1px solid rgba(148,163,184,0.3)', color: 'var(--text)' }}>
        {t('oqc.overview.spc.spec_nominal')} <span className="numeric ml-1">{fmt(d.nominal, 3)}{unit}</span>
        {tol && <span style={{ color: 'var(--muted)', marginLeft: 4 }}>{tol}</span>}
      </span>
      <span className="chip chip-cyan">
        {t('oqc.overview.spc.spec_lsl')} <span className="numeric ml-1">{fmt(d.toleranceMin, 3)}{unit}</span>
      </span>
    </div>
  );
}

/** ECharts panel wrapper with an honest empty-state when there are < 2 lots in scope. */
function ChartPanel({ title, testid, ready, emptyText, children }: { title: string; testid: string; ready: boolean; emptyText: string; children: React.ReactNode }) {
  return (
    <section className="panel p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>{title}</h3>
      {ready ? (
        <div data-testid={testid}>{children}</div>
      ) : (
        <div className="text-sm" style={{ color: 'var(--muted)' }}>{emptyText}</div>
      )}
    </section>
  );
}

/**
 * SPC pane — component + dimension + scope selectors → pooled capability (Cp/Cpk/mean/σ + histogram)
 * and the multi-lot X̄ / Cpk control charts. Histogram + KPIs render at n≥1; the X̄ and Cpk charts
 * need ≥ 2 lots in scope and otherwise show the honest empty-state (a 1-point control chart is
 * meaningless). A `?spcComponent=&spcDim=` query (from the phiếu ↗ deep-link) pre-selects.
 */
export default function OqcSpcPane() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  // The phiếu this SPC view was opened from (only on the ↗ deep-link). Without it the breadcrumb only
  // points back to the OQC list, leaving no way back to the lot the inspector was viewing.
  const originLotId = params.get('spcLot');
  // "Xem phiếu đo" always navigates forward to this lot's phiếu detail — a predictable view action
  // (not a history-back), so it lands on the phiếu regardless of how SPC was reached.
  const viewPhieu = () => navigate(`/oqc/phieu/${originLotId}`);

  const { data: components = [] } = useOqcComponentOptions();
  const componentOptions: SelectOption[] = useMemo(
    () => components.map((c) => ({ value: String(c.id), label: `${c.code} — ${c.partNo ?? c.nameVi}` })),
    [components],
  );

  const [componentId, setComponentId] = useState(params.get('spcComponent') ?? '');
  const firstComponentId = components[0] ? String(components[0].id) : '';
  const effectiveComponentId = componentId || firstComponentId;

  const { data: dims = [] } = useOqcSpcDimensions(effectiveComponentId ? Number(effectiveComponentId) : null);
  const [dimId, setDimId] = useState(params.get('spcDim') ?? '');
  const effectiveDimId = dimId || (dims[0] ? String(dims[0].dimensionId) : '');
  const dim = dims.find((d) => String(d.dimensionId) === effectiveDimId) ?? dims[0] ?? null;

  const [rangePreset, setRangePreset] = useState<RangePreset>(() =>
    parseRangePreset(params.get('spcRange')),
  );
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const range = useMemo(
    () => computeRange(rangePreset, customFrom, customTo),
    [rangePreset, customFrom, customTo],
  );

  const cid = effectiveComponentId ? Number(effectiveComponentId) : null;
  const did = effectiveDimId ? Number(effectiveDimId) : null;
  const { data: spc } = useOqcSpc(cid, did, range);
  const { data: series } = useOqcSpcSeries(cid, did, range);
  // X̄ run chart: one point per measurement (per-sample) from the trend endpoint — like IQC.
  const { data: trend } = useOqcTrend(cid, did, range, 30);
  const runSamples = useMemo(() => flattenSamples(trend), [trend]);

  if (components.length === 0) {
    return (
      <section data-testid="oqc-pane-spc">
        <div className="panel p-6 text-sm" style={{ color: 'var(--muted)' }}>{t('oqc.overview.spc.no_components')}</div>
      </section>
    );
  }

  const multiLot = (series?.lots.length ?? 0) >= 2;
  // Cpk is a per-lot statistic → still needs ≥ 2 lots; the X̄ run chart plots per-sample points so it
  // is meaningful even for a single lot (it shows that lot's individual readings).
  const cpkData = series && multiLot
    ? { labels: series.lots.map((l) => l.lotNo), cpks: series.lots.map((l) => l.cpk), lotNos: series.lots.map((l) => l.lotNo) }
    : null;

  return (
    <section data-testid="oqc-pane-spc">
      {/* Back to the originating phiếu — only when opened from a lot's sheet (spcLot in the URL). */}
      {originLotId && (
        <button
          type="button"
          onClick={viewPhieu}
          className="btn btn-ghost mb-4"
          data-testid="oqc-spc-back-to-phieu"
        >
          ↗ {t('oqc.overview.spc.back_to_phieu')}
        </button>
      )}

      {/* Filter bar */}
      <div className="panel p-4 mb-6">
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: '260px 260px 260px' }}>
          <div>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('oqc.overview.spc.label_component')}
            </label>
            <SearchableSelect
              options={componentOptions}
              value={effectiveComponentId}
              onChange={(v) => { setComponentId(v); setDimId(''); }}
              searchPlaceholder={t('oqc.overview.filter.search_component')}
              ariaLabel={t('oqc.overview.spc.label_component')}
            />
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('oqc.overview.spc.label_dimension')}
            </label>
            <select
              className="select w-full"
              aria-label={t('oqc.overview.spc.label_dimension')}
              value={effectiveDimId}
              onChange={(e) => setDimId(e.target.value)}
            >
              {dims.map((d) => (
                <option key={d.dimensionId} value={String(d.dimensionId)}>{d.dimensionCode}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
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
        </div>

        {/* Custom date range — only when the "Tùy chọn" preset is picked (mirrors IQC). */}
        {rangePreset === 'custom' && (
          <div className="grid gap-3 items-end mt-3" style={{ gridTemplateColumns: '260px 260px' }}>
            <div>
              <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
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
              <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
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
          </div>
        )}

        {dim && <SpecChips d={dim} t={t} />}
      </div>

      {dim == null && (
        <div className="panel p-6 text-sm mb-6" style={{ color: 'var(--muted)' }}>{t('oqc.overview.spc.no_numeric_dims')}</div>
      )}

      {/* KPI cards */}
      {spc && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          <SpcStatCard label={t('oqc.overview.spc.stat_mean')} value={fmt(spc.mean, 3)} />
          <SpcStatCard label={t('oqc.overview.spc.stat_sd')} value={fmt(spc.stdDev, 3)} />
          <SpcStatCard label={t('oqc.overview.spc.stat_cp')} value={fmt(spc.cp, 2)} extraClass="stat-card-yellow" hint={spc.cp == null ? t('common.spc.no_variation') : undefined} />
          <SpcStatCard label={t('oqc.overview.spc.stat_cpk')} value={fmt(spc.cpk, 2)} extraClass="stat-card-green" hint={spc.cpk == null ? t('common.spc.no_variation') : t('oqc.overview.spc.stat_cpk_hint')} />
        </div>
      )}

      {/* Histogram + X̄ */}
      {spc && (
        <div className="grid grid-cols-2 gap-6 mb-6">
          <section className="panel p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                {t('oqc.overview.spc.histogram_title')}
              </h3>
              <span className="text-xs" style={{ color: 'var(--muted)' }}>{t('oqc.overview.spc.n_samples', { n: spc.n })}</span>
            </div>
            {spc.histogram.length > 0 ? (
              <div data-testid="oqc-spc-histogram">
                <SpcHistogramChart data={{ bins: spc.histogram, nominal: dim?.nominal ?? null, usl: dim?.toleranceMax ?? null, lsl: dim?.toleranceMin ?? null, unit: dim?.unit ?? null, n: spc.n, mean: spc.mean, stdDev: spc.stdDev }} />
              </div>
            ) : (
              <div className="text-sm" style={{ color: 'var(--muted)' }}>{t('oqc.overview.spc.no_spc_data')}</div>
            )}
          </section>

          <ChartPanel title={t('oqc.overview.spc.xbar_title')} testid="oqc-xbar-chart" ready={runSamples.length > 0 && dim != null} emptyText={t('oqc.overview.spc.no_spc_data')}>
            {runSamples.length > 0 && dim && (
              <SampleRunChart
                data={{
                  samples: runSamples,
                  nominal: dim.nominal ?? null,
                  usl: dim.toleranceMax ?? null,
                  lsl: dim.toleranceMin ?? null,
                  unit: dim.unit,
                }}
              />
            )}
          </ChartPanel>
        </div>
      )}

      {/* Cpk timeline */}
      {spc && (
        <ChartPanel title={t('oqc.overview.spc.cpk_title')} testid="oqc-cpk-chart" ready={!!cpkData} emptyText={t('oqc.overview.spc.multi_lot_empty')}>
          {cpkData && <CpkTrendChart data={cpkData} />}
        </ChartPanel>
      )}
    </section>
  );
}

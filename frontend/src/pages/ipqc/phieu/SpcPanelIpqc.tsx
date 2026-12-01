import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IpqcItem } from '@/api/ipqc/types';
import { useIpqcItemSpc } from '@/api/ipqc/lots';
import type { IpqcSpcTrendPoint } from '@/api/ipqc/types';
import SpcHistogramChart from '@/components/charts/SpcHistogramChart';
import CpkTrendChart from '@/components/charts/CpkTrendChart';
import SampleRunChart from '@/components/charts/SampleRunChart';
import { RunSample } from '@/components/charts/options/sampleRun';
import { decimals } from './sheetUtils';

/* ── ECharts colour palette (mirrors mockup const C) ── */
const C = {
  warn: '#F59E0B',
  success: '#10B981',
} as const;

type IpqcRange = 'lot' | 'this_month' | '3m' | '6m' | '12m' | 'custom';

interface Props {
  lotId: number;
  item: IpqcItem;
  detail: { machine: string; sku: string; inspectionDate: string; shift: string | null };
}

/** Format a nullable number with fixed decimals. */
function fmt(v: number | null | undefined, d: number): string {
  return v != null ? v.toFixed(d) : '—';
}

/** ISO date → "dd/mm" short label. */
function dmLabel(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${+d}/${+m}/${y.slice(2)}`;
}

/** ISO date + shift → "dd/mm 9h" label for a Cpk-by-lot point. */
function shortLabel(iso: string, shift: string | null): string {
  return `${dmLabel(iso)} ${shift ?? ''}`.trim();
}

/** Local YYYY-MM-DD (no TZ shift — uses local date parts, never toISOString). */
function isoOf(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Resolve a preset to a {from,to} window, ANCHORED to the lot's inspection date (not today) —
 * the panel is opened on a specific, possibly historical, lot. 'lot' ⇒ null (single-lot).
 */
function computeRange(
  preset: IpqcRange,
  anchorIso: string,
  customFrom: string,
  customTo: string,
): { from: string; to: string } | null {
  if (preset === 'lot') return null;
  if (preset === 'custom') {
    return customFrom && customTo ? { from: customFrom, to: customTo } : null;
  }
  const [y, m, d] = anchorIso.split('-').map(Number);
  if (preset === 'this_month') {
    const from = new Date(y, m - 1, 1);
    const to = new Date(y, m, 0); // day 0 of next month = last day of this month
    return { from: isoOf(from), to: isoOf(to) };
  }
  const months = preset === '3m' ? 3 : preset === '6m' ? 6 : 12;
  const targetMonth = m - 1 - months; // 0-based; negative rolls the year back, handled by Date
  const lastDay = new Date(y, targetMonth + 1, 0).getDate(); // day 0 of next month = last day of target
  const from = new Date(y, targetMonth, Math.min(d, lastDay));
  return { from: isoOf(from), to: anchorIso };
}

/** Each numeric reading of this dim item becomes one point on the per-sample run chart. */
// eslint-disable-next-line react-refresh/only-export-components -- exported for unit tests
export function buildRunSamples(
  readings: (number | null)[],
  dateLabel: string,
  lotNo: string,
  lsl: number | null,
  usl: number | null,
): RunSample[] {
  // A null reading is a gap, not a sample: skip it but keep the positional seq of the rest.
  return readings.flatMap((value, i) =>
    value == null
      ? []
      : [{
          label: `${dateLabel} #${i + 1}`,
          value,
          lotNo,
          dateLabel,
          seq: i + 1,
          cav: 0,
          isOk: (lsl == null || value >= lsl) && (usl == null || value <= usl),
        }],
  );
}

/** Pooled mode: one X̄ point per lot (the lot's mean), ordered by date. */
function buildTrendMeanSamples(
  trend: IpqcSpcTrendPoint[],
  lotNo: string,
  lsl: number | null,
  usl: number | null,
): RunSample[] {
  return trend
    .filter((p) => p.mean != null)
    .map((p) => ({
      label: shortLabel(p.date, p.shift),
      value: p.mean as number,
      lotNo,
      dateLabel: dmLabel(p.date),
      seq: 1,
      cav: 0,
      isOk:
        (lsl == null || (p.mean as number) >= lsl) &&
        (usl == null || (p.mean as number) <= usl),
    }));
}

/**
 * SPC panel — hidden until a dim row is clicked. Fetches {spc,trend} from backend (never
 * recomputes Cp/Cpk on FE). Default range 'lot' = this lot only (unchanged behavior). Picking a
 * time preset pools the SAME dimension (machine+sku+model+name+spec) across lots in the window.
 */
export default function SpcPanelIpqc({ lotId, item, detail }: Props) {
  const { t } = useTranslation();
  const d = decimals(item.nominal);

  const [preset, setPreset] = useState<IpqcRange>('lot');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const range = computeRange(preset, detail.inspectionDate, customFrom, customTo);

  const { data: resp, isLoading } = useIpqcItemSpc(lotId, item.id, range);
  const spc = resp?.spc;
  const trend = resp?.trend ?? [];
  const pooled = range != null;

  /* ── X̄ run chart — per-reading (single lot) or one mean-per-lot (pooled) ── */
  const runSamples = pooled
    ? buildTrendMeanSamples(trend, detail.sku, item.lsl, item.usl)
    : buildRunSamples(item.readings, dmLabel(detail.inspectionDate), detail.sku, item.lsl, item.usl);

  /* ── Cpk-over-time ──
     Cpk is a per-lot statistic, so this chart only says something ACROSS lots. Under the panel's
     default 'Chỉ lô này' the main response carries a one-point trend, which drew a single lone dot
     and read as "biểu đồ Cpk không ra" (khách phản ánh). So the Cpk chart always looks at a window:
     when the panel is single-lot it fetches the same dim over the 3 months up to the lot's date.
     Everything above (Mean/σ/Cp/Cpk, histogram, X̄) stays scoped to the open phiếu.
     When pooled, this resolves to the SAME range as the main query ⇒ same query key ⇒ no extra
     request. */
  const cpkRange = pooled ? range : computeRange('3m', detail.inspectionDate, '', '');
  const { data: cpkResp } = useIpqcItemSpc(lotId, item.id, cpkRange);
  /* Drop null-cpk lots (no variation) so labels/cpks stay aligned */
  const cpkPts = (cpkResp?.trend ?? []).filter((p) => p.cpk != null);
  const trendLabels = cpkPts.map((p) => shortLabel(p.date, p.shift));
  const trendCpks = cpkPts.map((p) => +(p.cpk as number).toFixed(2));
  /* The open lot among the pooled ones — drawn larger so the reader keeps their place. Matched on
     lotId, not date+shift: the same sku runs several times in a shift, so date+shift would mark a
     sibling lot's point. -1 when this lot has no Cpk of its own (σ=0) — then nothing is marked. */
  const currentIdx = cpkPts.findIndex((p) => p.lotId === lotId);

  return (
    <div className="panel p-5" id="chart-card">
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h3 className="text-base font-bold" style={{ color: 'var(--accent-2)' }}>
          {t('ipqc.spc.title')} —{' '}
          <span id="chart-item-name" style={{ color: 'var(--text)' }}>
            {item.name} {item.unit ? `(${item.unit})` : ''}
          </span>
        </h3>

        {/* ── Range picker ── */}
        <div className="flex items-end gap-3 flex-wrap">
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('common.spcRange.label')}
            </label>
            <select
              className="select"
              aria-label={t('common.spcRange.label')}
              value={preset}
              onChange={(e) => setPreset(e.target.value as IpqcRange)}
            >
              <option value="lot">{t('common.spcRange.lot')}</option>
              <option value="this_month">{t('common.spcRange.this_month')}</option>
              <option value="3m">{t('common.spcRange.m3')}</option>
              <option value="6m">{t('common.spcRange.m6')}</option>
              <option value="12m">{t('common.spcRange.m12')}</option>
              <option value="custom">{t('common.spcRange.custom')}</option>
            </select>
          </div>
          {preset === 'custom' && (
            <>
              <div>
                <label
                  className="text-xs uppercase tracking-wider block mb-1"
                  style={{ color: 'var(--muted)' }}
                >
                  {t('common.spcRange.from')}
                </label>
                <input
                  type="date"
                  className="select"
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
                  className="select"
                  aria-label={t('common.spcRange.to')}
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Spec chips ── */}
      <div
        className="mt-1 mb-4 flex items-center gap-3 text-xs flex-wrap"
        style={{ color: 'var(--muted)' }}
      >
        <span>{t('ipqc.spc.spec_label')}</span>
        <span className="chip chip-cyan">
          {t('ipqc.spc.spec_usl')} <span className="numeric ml-1" id="c-usl">{item.usl ?? '—'}</span>
        </span>
        <span
          className="chip"
          style={{
            background: 'rgba(148,163,184,0.10)',
            border: '1px solid rgba(148,163,184,0.3)',
            color: 'var(--text)',
          }}
        >
          {t('ipqc.spc.spec_nominal')} <span className="numeric ml-1" id="c-nom">{item.nominal ?? '—'}</span>
        </span>
        <span className="chip chip-cyan">
          {t('ipqc.spc.spec_lsl')} <span className="numeric ml-1" id="c-lsl">{item.lsl ?? '—'}</span>
        </span>
      </div>

      {/* ── Loading state ── */}
      {isLoading && (
        <div className="py-8 text-sm" style={{ color: 'var(--muted)' }}>
          {t('ipqc.spc.loading')}
        </div>
      )}

      {/* ── Empty state when a range matches no data ── */}
      {spc && spc.n === 0 && !isLoading && (
        <div className="py-8 text-sm" style={{ color: 'var(--muted)' }}>
          {t('ipqc.spc.no_readings')}
        </div>
      )}

      {/* ── SPC content ── */}
      {spc && spc.n > 0 && (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-4 gap-4 mb-6">
            <div className="stat-card p-4">
              <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                {t('ipqc.spc.stat_mean')}
              </div>
              <div className="numeric text-2xl font-bold mt-1" id="c-mean">
                {fmt(spc.mean, d)}
              </div>
            </div>
            <div className="stat-card p-4">
              <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                {t('ipqc.spc.stat_sd')}
              </div>
              <div className="numeric text-2xl font-bold mt-1" id="c-sd">
                {fmt(spc.stdDev, 4)}
              </div>
            </div>
            <div className="stat-card stat-card-yellow p-4">
              <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                {t('ipqc.spc.stat_cp')}
              </div>
              <div className="numeric text-2xl font-bold mt-1 glow-yellow" id="c-cp">
                {fmt(spc.cp, 2)}
              </div>
              {spc.cp == null && (
                <div className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                  {t('common.spc.no_variation')}
                </div>
              )}
            </div>
            <div className="stat-card stat-card-green p-4">
              <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                {t('ipqc.spc.stat_cpk')}
              </div>
              <div className="numeric text-2xl font-bold mt-1 glow-green" id="c-cpk">
                {fmt(spc.cpk, 2)}
              </div>
              <div className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                {spc.cpk == null ? t('common.spc.no_variation') : t('ipqc.spc.stat_cpk_hint')}
              </div>
            </div>
          </div>

          {/* Histogram + X̄ chart (2-column grid) */}
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4
                  className="text-sm font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
                  {t('ipqc.spc.hist_title')}
                </h4>
                <span className="text-xs" style={{ color: 'var(--muted)' }}>
                  {t('ipqc.spc.n_samples', { n: spc.n })}
                </span>
              </div>
              <div id="ch-hist" style={{ height: 320 }}>
                <SpcHistogramChart
                  data={{ bins: spc.histogram, nominal: item.nominal, usl: item.usl, lsl: item.lsl, unit: item.unit, n: spc.n, mean: spc.mean, stdDev: spc.stdDev }}
                  height={320}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4
                  className="text-sm font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
                  {t('ipqc.spc.xbar_title')}
                </h4>
                <span className="text-xs" style={{ color: 'var(--muted)' }}>
                  {t('ipqc.spc.n_samples', { n: runSamples.length })}
                </span>
              </div>
              <div id="ch-xbar" style={{ height: 320 }}>
                {runSamples.length > 0 ? (
                  <SampleRunChart
                    data={{
                      samples: runSamples,
                      nominal: item.nominal,
                      usl: item.usl,
                      lsl: item.lsl,
                      unit: item.unit,
                      dec: d,
                    }}
                    height={320}
                  />
                ) : (
                  <div className="text-sm pt-4" style={{ color: 'var(--muted)' }}>
                    {t('ipqc.spc.no_readings')}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cpk over time */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4
                className="text-sm font-semibold uppercase tracking-wider"
                style={{ color: 'var(--muted)' }}
              >
                {t('ipqc.spc.cpk_title')}
              </h4>
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {/* Say WHICH lots the line covers — it is deliberately not the panel's range when the
                    panel is single-lot, so an unlabelled line would misread as "this phiếu only". */}
                {!pooled && trendCpks.length > 0 && (
                  <span className="mr-3" data-testid="cpk-window-note">
                    {t('ipqc.spc.cpk_window_3m', { n: trendCpks.length })}
                  </span>
                )}
                {t('ipqc.spc.threshold')}{' '}
                <span className="numeric" style={{ color: C.warn }}>
                  1.33
                </span>{' '}
                /{' '}
                <span className="numeric" style={{ color: C.success }}>
                  1.67
                </span>
              </span>
            </div>
            <div id="ch-cpk" style={{ height: 280 }}>
              {trendCpks.length > 0 ? (
                <CpkTrendChart
                  data={{
                    labels: trendLabels,
                    cpks: trendCpks,
                    highlightIndex: currentIdx >= 0 ? currentIdx : undefined,
                  }}
                  height={280}
                />
              ) : (
                <div className="text-sm pt-4" style={{ color: 'var(--muted)' }}>
                  {t('ipqc.spc.no_cpk')}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

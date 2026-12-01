import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, TOOLTIP_BASE, AXIS_LABEL_SM } from '../echartsTheme';

/** One backend-computed histogram bin (data-framed: bins span [dataMin, dataMax]). */
export interface SpcHistogramBin {
  lower: number;
  upper: number;
  count: number;
}

export interface SpcHistogramData {
  bins: SpcHistogramBin[];
  nominal: number | null;
  /** Spec bounds; drawn as overlay reference lines when present (a one-sided spec leaves one null). */
  usl?: number | null;
  lsl?: number | null;
  unit: string | null;
  /** Sample stats from the same SPC response as the bins; drive the normal-fit curve. Omit to hide it. */
  n?: number | null;
  mean?: number | null;
  stdDev?: number | null;
}

/** Decimal places fine enough to tell adjacent bin edges apart. */
function decimalsFor(bins: SpcHistogramBin[]): number {
  const width = bins.length ? bins[0].upper - bins[0].lower : 0;
  if (width <= 0) return 2;
  // e.g. width 0.003 → 4 decimals; clamp to a readable 2–4.
  const d = Math.ceil(-Math.log10(width)) + 1;
  return Math.min(Math.max(d, 2), 4);
}

const NOMINAL_LINE = 'rgba(148,163,184,0.5)';

/** Normal-fit curve: chrome, not a verdict — a neutral tone so it never reads as an OK/NG signal. */
const FIT_CURVE_LINE = 'rgba(203,213,225,0.75)';
const FIT_CURVE_SAMPLES = 96;
const FIT_SERIES = 'fit';

/**
 * The normal curve the sample (n, mean, stdDev) implies, sampled across the drawing extent and scaled
 * from a density into counts (× n × binWidth) so it shares the histogram's y-axis. Returns [] when the
 * fit is undefined — no spread (all values identical), no samples, or stats the caller didn't pass.
 */
function normalFitPoints(d: SpcHistogramData, lo: number, hi: number): [number, number][] {
  const { n, mean, stdDev } = d;
  if (n == null || mean == null || stdDev == null) return [];
  if (!(stdDev > 0) || !(n > 0) || !d.bins.length) return [];
  const binWidth = d.bins[0].upper - d.bins[0].lower;
  if (!(binWidth > 0)) return [];
  const scale = (n * binWidth) / (stdDev * Math.sqrt(2 * Math.PI));
  const step = (hi - lo) / (FIT_CURVE_SAMPLES - 1);
  return Array.from({ length: FIT_CURVE_SAMPLES }, (_, i) => {
    const x = lo + i * step;
    const z = (x - mean) / stdDev;
    return [x, scale * Math.exp(-0.5 * z * z)] as [number, number];
  });
}

/** Gap between adjacent columns, in px. Columns are drawn contiguously (each within its own bin) with
 *  this gap carved out, so bars never overlap even when the measured values sit close together. */
const BAR_GAP_PX = 2;

/**
 * SPC capability histogram (Minitab-style): bars are the backend's data-framed bins (never recomputed
 * in the browser), drawn on a VALUE x-axis at their true numeric positions via a custom renderItem. The
 * axis extends to include the spec limits, so LSL/USL sit at the edges as red dotted overlay lines (with
 * the nominal dashed) — the shape of the distribution AND the headroom to each limit are both visible.
 * Bars whose centre is outside [LSL, USL] are red.
 */
export function buildSpcHistogramOption(d: SpcHistogramData): EChartsOption {
  const dec = decimalsFor(d.bins);
  const unit = d.unit ? ` ${d.unit}` : '';
  const total = d.bins.reduce((s, b) => s + b.count, 0) || 1;
  const maxCount = d.bins.reduce((m, b) => Math.max(m, b.count), 0) || 1;

  const dataLo = d.bins.length ? d.bins[0].lower : 0;
  const dataHi = d.bins.length ? d.bins[d.bins.length - 1].upper : 1;
  // Extend the axis to include the spec limits + nominal so they always render at the edges.
  const lo = Math.min(dataLo, d.lsl ?? Infinity, d.nominal ?? Infinity);
  const hi = Math.max(dataHi, d.usl ?? -Infinity, d.nominal ?? -Infinity);
  const pad = (hi - lo) * 0.04 || 1;

  const fit = normalFitPoints(d, lo - pad, hi + pad);
  // A tight distribution peaks above the tallest bar; let the curve set the ceiling so its apex isn't clipped.
  const yMax = fit.reduce((m, [, y]) => Math.max(m, y), maxCount);

  const inSpec = (c: number) => (d.lsl == null || c >= d.lsl) && (d.usl == null || c <= d.usl);

  // Overlay lines at literal x values — a value axis needs no fractional-category positioning.
  const label = (name: string, v: number) => `${name} ${v.toFixed(dec)}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const specLines: any[] = [];
  if (d.lsl != null) specLines.push({ xAxis: d.lsl, lineStyle: { color: CHART_COLORS.danger, type: 'dotted' }, label: { formatter: label('LSL', d.lsl), position: 'insideEndTop', color: CHART_COLORS.danger, fontSize: 10 } });
  if (d.usl != null) specLines.push({ xAxis: d.usl, lineStyle: { color: CHART_COLORS.danger, type: 'dotted' }, label: { formatter: label('USL', d.usl), position: 'insideEndTop', color: CHART_COLORS.danger, fontSize: 10 } });
  if (d.nominal != null) specLines.push({ xAxis: d.nominal, lineStyle: { color: NOMINAL_LINE, type: 'dashed' }, label: { show: false } });

  return {
    backgroundColor: 'transparent',
    grid: { left: 40, right: 40, top: 18, bottom: 28 },
    tooltip: {
      ...TOOLTIP_BASE,
      formatter: (params: unknown) => {
        // Axis trigger also hands us the fit curve's point; the readout is about the bin under the cursor.
        const all = Array.isArray(params) ? params : [params];
        const p = all.find((x) => (x as { seriesName?: string }).seriesName !== FIT_SERIES);
        if (!p) return '';
        const i = (p as { dataIndex: number }).dataIndex;
        const b = d.bins[i];
        if (!b) return '';
        const pct = ((b.count / total) * 100).toFixed(1);
        return (
          `<b>${b.lower.toFixed(dec)} – ${b.upper.toFixed(dec)}${unit}</b><br/>` +
          `Số mẫu: <b>${b.count}</b> (${pct}%)`
        );
      },
    },
    xAxis: {
      type: 'value',
      min: lo - pad,
      max: hi + pad,
      ...AXIS_STYLE,
      axisLabel: { ...AXIS_LABEL_SM, hideOverlap: true, formatter: (v: number) => v.toFixed(dec) },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: yMax,
      minInterval: 1,
      ...AXIS_STYLE,
      axisLabel: { ...AXIS_LABEL_SM },
    },
    series: [
      {
        name: 'count',
        type: 'custom',
        data: d.bins.map((b) => [b.lower, b.upper, b.count]),
        encode: { x: [0, 1], y: 2 },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        renderItem: (_params: any, api: any) => {
          const lower = api.value(0);
          const upper = api.value(1);
          const count = api.value(2);
          const start = api.coord([lower, 0]);
          const end = api.coord([upper, count]);
          const h = start[1] - end[1];
          // Column fills its bin minus a gap on each side, so adjacent bars keep a little space and never
          // overlap — even when the values are close and the bins map to a narrow band. The gap shrinks
          // with the bin so a very tight cluster still renders separated columns rather than a solid block.
          const natural = Math.max(end[0] - start[0], 0);
          const gap = Math.min(BAR_GAP_PX, natural * 0.25);
          const w = Math.max(natural - gap, 0.5);
          const center = (lower + upper) / 2;
          return {
            type: 'rect',
            shape: { x: start[0] + gap / 2, y: end[1], width: w, height: h },
            style: { fill: inSpec(center) ? CHART_COLORS.accent : CHART_COLORS.danger },
          };
        },
        markLine: specLines.length
          ? {
              // ECharts rounds a markLine's POSITION to `precision` dp (default 2): a 0.097 LSL was
              // drawn at 0.10 while its label still read 0.0970. Keep spec bounds exact.
              precision: 10,
              silent: true,
              symbol: 'none',
              label: { fontSize: 10 },
              data: specLines,
            }
          : undefined,
      },
      ...(fit.length
        ? [
            {
              name: FIT_SERIES,
              type: 'line' as const,
              data: fit,
              smooth: true,
              symbol: 'none' as const,
              silent: true,
              z: 3,
              lineStyle: { color: FIT_CURVE_LINE, width: 1.5 },
            },
          ]
        : []),
    ],
  };
}

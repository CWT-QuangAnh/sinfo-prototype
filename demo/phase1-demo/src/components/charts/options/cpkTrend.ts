import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, TOOLTIP_BASE, AXIS_LABEL_SM } from '../echartsTheme';

export interface CpkTrendData {
  /** x-axis labels — one per lot (date "19/5"). */
  labels: string[];
  /** Per-lot Cpk; `null` for a degenerate (no-variation) lot — ECharts renders it as a line gap. */
  cpks: (number | null)[];
  /** Per-point lot numbers for the tooltip. */
  lotNos?: string[];
  /** Index of the lot the caller is currently viewing — drawn larger so it is findable among the
   *  pooled lots. Omit when the chart is not opened from one particular lot. */
  highlightIndex?: number;
  /** Acceptance / good thresholds drawn as reference lines. */
  warnAt?: number; // default 1.33 ("đạt")
  goodAt?: number; // default 1.67 ("tốt")
}

/**
 * Cpk-over-time: one point per lot (Cpk is a per-lot statistic). Points colour by capability
 * (≥1.67 good, ≥1.33 ok, else danger); dashed lines mark the thresholds. Mockup-style dark tooltip.
 */
export function buildCpkTrendOption(d: CpkTrendData): EChartsOption {
  const warnAt = d.warnAt ?? 1.33;
  const goodAt = d.goodAt ?? 1.67;
  return {
    backgroundColor: 'transparent',
    grid: { left: 38, right: 18, top: 18, bottom: 30 },
    tooltip: {
      ...TOOLTIP_BASE,
      formatter: (params: unknown) => {
        const p = Array.isArray(params) ? params[0] : params;
        const i = (p as { dataIndex: number }).dataIndex;
        const c = d.cpks[i];
        return `<b>${d.labels[i] ?? ''}</b><br/>Cpk: <b>${c != null ? c.toFixed(2) : '—'}</b>`;
      },
    },
    xAxis: {
      type: 'category',
      data: d.labels,
      ...AXIS_STYLE,
      axisLabel: { ...AXIS_LABEL_SM, hideOverlap: true },
    },
    yAxis: { type: 'value', scale: true, min: 0, ...AXIS_STYLE, axisLabel: { ...AXIS_LABEL_SM } },
    series: [
      {
        name: 'cpk',
        type: 'line',
        data: d.cpks,
        smooth: true,
        // Lots with zero within-lot variation have NO Cpk (σ=0 → undefined), and on dimensions measured
        // to a coarse resolution that is most of them — leaving the line shattered into isolated dots.
        // Bridge the gaps so the trend stays readable; CpkTrendChart captions how many lots the line is
        // drawn *through*, so a continuous line is never mistaken for continuous data.
        connectNulls: true,
        showSymbol: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        symbolSize: (_v: unknown, p: any) => (p.dataIndex === d.highlightIndex ? 13 : 6),
        lineStyle: { color: CHART_COLORS.accent, width: 2 },
        areaStyle: { color: 'rgba(56,189,248,0.12)' },
        itemStyle: {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          color: (p: any) =>
            p.value >= goodAt ? CHART_COLORS.success : p.value >= warnAt ? CHART_COLORS.warn : CHART_COLORS.danger,
        },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { fontSize: 10 },
          data: [
            { yAxis: warnAt, lineStyle: { color: CHART_COLORS.warn, type: 'dashed' }, label: { formatter: String(warnAt), position: 'insideEndTop', color: CHART_COLORS.warn } },
            { yAxis: goodAt, lineStyle: { color: CHART_COLORS.success, type: 'dashed' }, label: { formatter: String(goodAt), position: 'insideEndTop', color: CHART_COLORS.success } },
          ],
        },
      },
    ],
  };
}

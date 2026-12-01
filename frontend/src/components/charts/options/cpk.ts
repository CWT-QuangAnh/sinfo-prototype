import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, DEFAULT_GRID } from '../echartsTheme';
import { histogram, cpk } from '../stats';

/** Capability rating → glow class (≥1.33 capable, ≥1.0 marginal, else incapable). */
export function cpkRatingClass(cpkValue: number): string {
  if (cpkValue >= 1.33) return 'glow-green';
  if (cpkValue >= 1.0) return 'glow-yellow';
  return 'glow-red';
}

export function buildCpkOption(
  values: number[],
  usl: number,
  lsl: number,
  bins = 8,
): { option: EChartsOption; cpkValue: number } {
  const h = histogram(values, bins);
  const labels = h.counts.map((_, i) => h.edges[i].toFixed(1));
  const cpkValue = cpk(values, usl, lsl);
  const option: EChartsOption = {
    grid: { ...DEFAULT_GRID, top: 24 },
    xAxis: { type: 'category', data: labels, ...AXIS_STYLE },
    yAxis: { type: 'value', ...AXIS_STYLE },
    series: [
      {
        type: 'bar',
        data: h.counts,
        itemStyle: { color: CHART_COLORS.accent },
        barCategoryGap: '2%',
        markLine: {
          symbol: 'none',
          data: [
            { xAxis: usl.toFixed(1), lineStyle: { color: CHART_COLORS.danger, type: 'dashed' } },
            { xAxis: lsl.toFixed(1), lineStyle: { color: CHART_COLORS.danger, type: 'dashed' } },
          ],
        },
      },
    ],
  };
  return { option, cpkValue };
}

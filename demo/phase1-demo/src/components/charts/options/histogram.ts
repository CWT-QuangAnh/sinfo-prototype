import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, DEFAULT_GRID } from '../echartsTheme';
import { histogram } from '../stats';

export function buildHistogramOption(values: number[], bins = 8): EChartsOption {
  const h = histogram(values, bins);
  const labels = h.counts.map((_, i) => `${h.edges[i].toFixed(1)}`);
  return {
    grid: DEFAULT_GRID,
    xAxis: { type: 'category', data: labels, ...AXIS_STYLE },
    yAxis: { type: 'value', ...AXIS_STYLE },
    series: [{ type: 'bar', data: h.counts, itemStyle: { color: CHART_COLORS.accent }, barCategoryGap: '2%' }],
  };
}

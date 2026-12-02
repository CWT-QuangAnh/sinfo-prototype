import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, DEFAULT_GRID } from '../echartsTheme';

export interface StackedBarData {
  categories: string[];
  done: number[];
  remaining: number[];
}

export function buildStackedBarOption(d: StackedBarData): EChartsOption {
  return {
    grid: DEFAULT_GRID,
    xAxis: { type: 'category', data: d.categories, ...AXIS_STYLE },
    yAxis: { type: 'value', ...AXIS_STYLE },
    series: [
      { name: 'done', type: 'bar', stack: 'total', data: d.done, itemStyle: { color: CHART_COLORS.success } },
      { name: 'remaining', type: 'bar', stack: 'total', data: d.remaining, itemStyle: { color: CHART_COLORS.grid } },
    ],
  };
}

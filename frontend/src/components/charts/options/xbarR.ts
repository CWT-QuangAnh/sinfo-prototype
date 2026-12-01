import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, DEFAULT_GRID } from '../echartsTheme';
import { mean } from '../stats';

export interface SubgroupStats {
  xbar: number[];
  ranges: number[];
}

export function subgroupStats(subgroups: number[][]): SubgroupStats {
  return {
    xbar: subgroups.map(mean),
    ranges: subgroups.map((g) => Math.max(...g) - Math.min(...g)),
  };
}

function lineOption(data: number[], center: number, color: string): EChartsOption {
  const labels = data.map((_, i) => String(i + 1));
  return {
    grid: DEFAULT_GRID,
    xAxis: { type: 'category', data: labels, ...AXIS_STYLE },
    yAxis: { type: 'value', scale: true, ...AXIS_STYLE },
    series: [
      {
        type: 'line',
        data,
        lineStyle: { color },
        itemStyle: { color },
        markLine: { symbol: 'none', data: [{ yAxis: center, lineStyle: { color: CHART_COLORS.muted, type: 'dashed' } }] },
      },
    ],
  };
}

export function buildXbarROption(subgroups: number[][]): { xbar: EChartsOption; r: EChartsOption } {
  const { xbar, ranges } = subgroupStats(subgroups);
  return {
    xbar: lineOption(xbar, mean(xbar), CHART_COLORS.accent),
    r: lineOption(ranges, mean(ranges), CHART_COLORS.warn),
  };
}

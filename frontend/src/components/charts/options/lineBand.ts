import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, DEFAULT_GRID, TOOLTIP_BASE } from '../echartsTheme';

export interface LineBandData {
  labels: string[];
  points: number[];
  nominal: number;
  usl: number;
  lsl: number;
}

export function buildLineBandOption(d: LineBandData): EChartsOption {
  return {
    grid: DEFAULT_GRID,
    tooltip: {
      ...TOOLTIP_BASE,
      formatter: (params: unknown) => {
        const p = Array.isArray(params) ? params[0] : params;
        const i = (p as { dataIndex: number }).dataIndex;
        return `<b>${d.labels[i] ?? ''}</b><br/>${(d.points[i] ?? 0).toFixed(3)}`;
      },
    },
    xAxis: { type: 'category', data: d.labels, ...AXIS_STYLE },
    yAxis: { type: 'value', scale: true, ...AXIS_STYLE },
    series: [
      {
        name: 'measured',
        type: 'line',
        data: d.points,
        smooth: true,
        showSymbol: true,
        lineStyle: { color: CHART_COLORS.accent },
        itemStyle: { color: CHART_COLORS.accent },
        markLine: {
          precision: 10, // ECharts rounds markLine positions to 2 dp by default
          symbol: 'none',
          data: [
            { yAxis: d.usl, lineStyle: { color: CHART_COLORS.danger, type: 'dashed' } },
            { yAxis: d.nominal, lineStyle: { color: CHART_COLORS.muted, type: 'dotted' } },
            { yAxis: d.lsl, lineStyle: { color: CHART_COLORS.danger, type: 'dashed' } },
          ],
        },
      },
    ],
  };
}

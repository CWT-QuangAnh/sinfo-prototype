import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, TOOLTIP_BASE, AXIS_LABEL_SM } from '../echartsTheme';

export interface MoldUsageChartData {
  /** Period labels — '2016' (annual) or '2017-03' (monthly), one per x slot. */
  labels: string[];
  /** Delivered shots (PCS) per period (null = gap, the mold idle that month). */
  pcs: (number | null)[];
  /** Cumulative %-of-lifespan per period (e.g. 60.1); may exceed 100. */
  ratioPct: (number | null)[];
  /** Localized legend/series label for the bars (e.g. "Shot giao/kỳ"). */
  pcsLabel: string;
  /** Localized legend/series label for the cumulative-% line. */
  ratioLabel: string;
}

/**
 * Retired-mold usage history: monthly delivered pcs as bars (left axis) with the cumulative
 * %-of-lifespan as a line on a right axis. A dashed 100% reference marks "rated life reached"; nulls
 * render as gaps (the per-mold series is sparse) rather than collapsing the timeline.
 */
export function buildMoldUsageOption(d: MoldUsageChartData): EChartsOption {
  return {
    backgroundColor: 'transparent',
    grid: { left: 56, right: 52, top: 24, bottom: 40 },
    legend: {
      data: [d.pcsLabel, d.ratioLabel],
      top: 0,
      textStyle: { color: CHART_COLORS.muted, fontSize: 11 },
    },
    tooltip: { ...TOOLTIP_BASE },
    xAxis: {
      type: 'category',
      data: d.labels,
      ...AXIS_STYLE,
      axisLabel: { ...AXIS_LABEL_SM, hideOverlap: true, rotate: 45 },
    },
    yAxis: [
      {
        type: 'value',
        ...AXIS_STYLE,
        axisLabel: { ...AXIS_LABEL_SM },
      },
      {
        type: 'value',
        position: 'right',
        ...AXIS_STYLE,
        splitLine: { show: false },
        axisLabel: { ...AXIS_LABEL_SM, formatter: '{value}%' },
      },
    ],
    series: [
      {
        name: d.pcsLabel,
        type: 'bar',
        data: d.pcs,
        yAxisIndex: 0,
        itemStyle: { color: CHART_COLORS.accent, borderRadius: [2, 2, 0, 0] },
      },
      {
        name: d.ratioLabel,
        type: 'line',
        data: d.ratioPct,
        yAxisIndex: 1,
        smooth: true,
        connectNulls: false,
        showSymbol: true,
        symbolSize: 5,
        lineStyle: { color: CHART_COLORS.warn, width: 2 },
        itemStyle: { color: CHART_COLORS.warn },
        markLine: {
          silent: true,
          symbol: 'none',
          data: [
            {
              yAxis: 100,
              lineStyle: { color: CHART_COLORS.danger, type: 'dashed' },
              label: { formatter: '100%', position: 'insideEndTop', color: CHART_COLORS.danger, fontSize: 10 },
            },
          ],
        },
      },
    ],
  };
}

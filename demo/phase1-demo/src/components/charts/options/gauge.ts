import type { EChartsOption } from 'echarts';
import { CHART_COLORS } from '../echartsTheme';

/** Shrink the centre readout as the formatted string grows so extra digits
 *  ("100.0%" vs "0.0%") never overflow the arc. `base` fits the common 4-char
 *  case ("0.0%"); each character beyond that steps the size down by 4px. */
function detailFontSize(text: string, base: number): number {
  const BASELINE = 4; // "0.0%"
  const STEP = 4;
  return base - Math.max(0, text.length - BASELINE) * STEP;
}

export function ratioGaugeColor(value: number, lo: number, hi: number): string {
  if (value <= lo) return CHART_COLORS.success;
  if (value <= hi) return CHART_COLORS.warn;
  return CHART_COLORS.danger;
}

/** Neutral gauge rail — same tone as {@link buildGaugeOption}, so the wall has ONE gauge system. */
const GAUGE_RAIL = 'rgba(148,163,184,0.12)';
/** Lower-is-better ratio gauge (e.g. BTCL defect %). `lo`/`hi` are the green/yellow upper bounds.
 *  Mirrors mockup/wall-v2.html `ratioGaugeOpt`: 240° arc (210°→-30°), no needle, rounded glowing
 *  progress, centre dropped to 65%, 2-decimal % + the series name below. The mockup's translucent
 *  threshold bands are deliberately dropped — see the axisLine comment. */
/** Optional geometry overrides. Defaults reproduce the mockup gauge; a wide-but-short tile (BTCL)
 *  passes a larger `radius` + bigger fonts to fill the horizontal slack the height-bound arc leaves. */
export interface RatioGaugeStyle {
  radius?: string;
  center?: [string, string];
  arcWidth?: number;
  detailBase?: number;
  titleSize?: number;
  titleOffset?: string;
}

export function buildRatioGaugeOption(
  value: number,
  lo: number,
  hi: number,
  max: number,
  name = '',
  style: RatioGaugeStyle = {},
): EChartsOption {
  const color = ratioGaugeColor(value, lo, hi);
  const text = `${value.toFixed(1)}%`;
  const {
    radius = '100%',
    center = ['50%', '65%'],
    arcWidth = 11,
    detailBase = 34,
    titleSize = 15,
    titleOffset = '42%',
  } = style;
  return {
    series: [{
      type: 'gauge', radius, center,
      startAngle: 210, endAngle: -30, min: 0, max,
      progress: { show: true, width: arcWidth, roundCap: true, itemStyle: { color, shadowColor: color, shadowBlur: 12 } },
      // ONE hue on the tile, and it means the status: the track is neutral and only the progress arc
      // is coloured. The old green/orange/red threshold bands put all three verdict colours on screen
      // at once, so the arc's own colour stopped reading as the verdict — see the wall rule "one hue
      // per status". The target is not marked on the arc at all; the "Mục tiêu ≤ x%" caption below
      // carries it, which keeps the ring free of any second mark to decode.
      axisLine: { lineStyle: { width: arcWidth, color: [[1, GAUGE_RAIL]] } },
      pointer: { show: false }, anchor: { show: false },
      axisLabel: { show: false }, axisTick: { show: false }, splitLine: { show: false },
      title: { offsetCenter: [0, titleOffset], color: CHART_COLORS.muted, fontSize: titleSize, fontFamily: 'Inter', fontWeight: 600 },
      detail: {
        offsetCenter: [0, '12%'], valueAnimation: true,
        formatter: (v: number) => `${v.toFixed(1)}%`,
        color, fontFamily: 'Fira Code', fontSize: detailFontSize(text, detailBase), fontWeight: 'bold',
      },
      data: [{ value, name }],
    }],
  };
}

export function gaugeColor(value: number): string {
  if (value >= 95) return CHART_COLORS.success;
  if (value >= 80) return CHART_COLORS.warn;
  return CHART_COLORS.danger;
}

/** Higher-is-better gauge (IQC/OQC/IPQC OK%). Mirrors mockup/wall-v2.html `gaugeOpt`: a clean
 *  240° open arc (210°→-30°) at radius 95% with progress fill and every tick/label/splitline
 *  hidden. The default ECharts gauge is a 270° circle WITH a 0..100 number ring that renders
 *  outside the arc and overflows the narrow IPQC column into the neighbouring bar chart — hence
 *  axisLabel/axisTick/splitLine are explicitly off and the radius/angles are pinned. */
export function buildGaugeOption(value: number): EChartsOption {
  const color = gaugeColor(value);
  const formatValue = (v: number) => `${v >= 100 ? '100' : v.toFixed(1)}%`;
  return {
    series: [
      {
        type: 'gauge',
        radius: '95%',
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max: 100,
        progress: { show: true, width: 10, itemStyle: { color } },
        axisLine: { lineStyle: { width: 10, color: [[1, 'rgba(148,163,184,0.12)']] } },
        pointer: { show: false },
        anchor: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        detail: {
          offsetCenter: [0, '-5%'],
          valueAnimation: true,
          formatter: formatValue,
          color,
          fontFamily: 'Fira Code',
          fontSize: detailFontSize(formatValue(value), 28),
          fontWeight: 'bold',
        },
        data: [{ value }],
      },
    ],
  };
}

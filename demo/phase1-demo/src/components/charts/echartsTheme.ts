import { tokens } from '@/styles/tokens';

export const CHART_COLORS = {
  accent: tokens.accent,
  success: tokens.success,
  warn: tokens.warn,
  danger: tokens.danger,
  text: tokens.text,
  muted: tokens.muted,
  /** Panel background — used as a marker halo so touching symbols stay countable. */
  panel: tokens.panel,
  grid: 'rgba(148,163,184,0.15)',
} as const;

/** Common axis/text styling applied by every option builder. */
export const AXIS_STYLE = {
  axisLine: { lineStyle: { color: CHART_COLORS.grid } },
  axisLabel: { color: CHART_COLORS.muted, fontFamily: 'Fira Code' },
  splitLine: { lineStyle: { color: CHART_COLORS.grid } },
};

/** Default cartesian grid shared by the simple charts (histogram/lineBand/stackedBar/xbarR).
 *  cpk uses the same with `top: 24` (`{ ...DEFAULT_GRID, top: 24 }`). */
export const DEFAULT_GRID = { left: 40, right: 16, top: 16, bottom: 24 };

/** Dark mockup-style tooltip base (axis trigger). Builders spread this and add their own
 *  `formatter` (and `axisPointer` for the bar charts). */
export const TOOLTIP_BASE = {
  trigger: 'axis' as const,
  backgroundColor: 'rgba(15,22,38,0.95)',
  borderColor: 'rgba(56,189,248,0.3)',
  textStyle: { color: CHART_COLORS.text, fontSize: 12 },
};

/** Compact (10px) variant of the shared axis-label style for the dense SPC/trend charts. */
export const AXIS_LABEL_SM = { ...AXIS_STYLE.axisLabel, fontSize: 10 };

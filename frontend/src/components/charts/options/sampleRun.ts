import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, TOOLTIP_BASE, AXIS_LABEL_SM } from '../echartsTheme';

/** Colour of the line segments joining a "Sát NG" (△) lot's own points — orange (the "near-limit"
 *  warning tone). Spec lines (USL/LSL) use red instead, so the two never blur together. */
const WARN_LINE_COLOR = CHART_COLORS.warn; // orange

/** One stroke width and round joins for every run-chart line, so an overlay segment lies exactly on
 *  the base line beneath it (no blue edge showing) and sharp turns don't spike into miter points. */
const LINE_WIDTH = 1.5;
const LINE_SHAPE = { cap: 'round', join: 'round' } as const;

/** Above this many points the x-axis drops the "#STT" suffix so the (year-bearing) date labels stay
 *  legible — the STT is still in the tooltip. Below it, keep "#STT" to tell same-day samples apart. */
const SEQ_ON_AXIS_MAX = 30;

/** One measured value plotted as its own point on the run chart. */
export interface RunSample {
  /** x-axis category: date + sample sequence, e.g. "19/5 #2". */
  label: string;
  value: number;
  /** Lot identity key only — never rendered. Callers may put any stable
   *  discriminator here, so it is not necessarily a lot number a user would recognise. */
  lotNo: string;
  /**
   * Lot to name the point by in the tooltip when it has no cavity to name it by. Opt-in, and separate
   * from `lotNo`: only set it when the value truly identifies THIS sample's lot. An IQC lot row spans a
   * whole ngày KT, so its joined lot_no ("116198,116641") would name lots the point does not belong to
   * — better to print nothing than to print a lot that is wrong.
   */
  lotLabel?: string | null;
  dateLabel: string; // "19/5"
  seq: number;
  cav: number; // 0 for LOTNO lots
  isOk: boolean;
  /** This sample is "Sát NG" (△) — coloured orange (unless out-of-spec). Granularity depends on the
   *  caller: per-lot for OQC (`warnMode: 'line'`), per measurement for IQC (`warnMode: 'point'`). */
  isWarn?: boolean;
}

export interface SampleRunData {
  samples: RunSample[];
  /** Spec lines; a null bound (one-sided spec, e.g. a lower-bound-only "Trên X") is simply not drawn. */
  nominal: number | null;
  usl: number | null;
  lsl: number | null;
  unit: string | null;
  /** Decimal places for the value/axis; derived from the spec if omitted. */
  dec?: number;
  /**
   * Where the "Sát NG" (△) signal is drawn.
   * - `'line'` (default, OQC): the flag is per-LOT, so the orange overlay line spans that lot's points.
   * - `'point'` (IQC): the flag is per measurement. Only flagged points get a marker (■ đỏ NG — which
   *   outranks — / △ cam Sát NG), and the segment between two x-axis neighbours is coloured only when
   *   BOTH are flagged: đỏ when both are NG, otherwise cam (the milder end), so a red stroke always
   *   means consecutive NG readings.
   */
  warnMode?: 'line' | 'point';
}

/** Decimal places needed to show `nums` without rounding, clamped to a readable 2–4. Exported so a
 *  caller can derive the run chart's precision from the measured VALUES (their true precision) rather
 *  than from the spec — a coarse spec (e.g. 0.200/0.000) must not round 3-dp data down to 2 dp. */
export function decimalsOf(...nums: number[]): number {
  let max = 0;
  for (const n of nums) {
    const s = String(n);
    const i = s.indexOf('.');
    if (i >= 0) max = Math.max(max, s.length - i - 1);
  }
  return Math.min(Math.max(max, 2), 4);
}

/**
 * Per-sample run chart: every individual measurement is one point (mirrors the histogram, which also
 * counts each sample). Points colour by in/out of spec; the dark mockup-style tooltip shows date · STT
 * (· Cav) · lot · value. Spec lines (USL/LSL) frame the band.
 */
export function buildSampleRunOption(d: SampleRunData): EChartsOption {
  const dec = d.dec ?? decimalsOf(d.nominal ?? 0, d.usl ?? 0, d.lsl ?? 0);
  const unit = d.unit ? ` ${d.unit}` : '';
  const samples = d.samples;
  const byPoint = d.warnMode === 'point';

  // Per-point overlay lines (IQC). Each colour is ONE series of [xIndex, value] pairs covering the runs
  // of consecutive segments in that colour; a '-' item ends the current stroke.
  const ngLine: (number | string)[][] = [];
  const warnLine: (number | string)[][] = [];
  const flagged = (s: RunSample) => !s.isOk || !!s.isWarn;
  if (byPoint) {
    let prevTarget: typeof ngLine | null = null;
    for (let i = 0; i + 1 < samples.length; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const target = flagged(a) && flagged(b) ? (!a.isOk && !b.isOk ? ngLine : warnLine) : null;
      if (target !== prevTarget && prevTarget) prevTarget.push([i, '-']); // close the previous stroke
      if (target) {
        if (target !== prevTarget) target.push([i, a.value]);
        target.push([i + 1, b.value]);
      }
      prevTarget = target;
    }
  }

  // Only draw spec lines that exist — a one-sided spec leaves the other bound null.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const specLines: any[] = [];
  if (d.usl != null) specLines.push({ yAxis: d.usl, lineStyle: { color: CHART_COLORS.danger, type: 'dotted' }, label: { formatter: 'USL', position: 'insideEndTop', color: CHART_COLORS.danger } });
  if (d.lsl != null) specLines.push({ yAxis: d.lsl, lineStyle: { color: CHART_COLORS.danger, type: 'dotted' }, label: { formatter: 'LSL', position: 'insideEndBottom', color: CHART_COLORS.danger } });

  // Frame the y-axis to span BOTH the measured samples and every spec bound, so USL/LSL are always
  // visible. A bare `scale: true` fits only the sample values, clipping a spec line that sits outside
  // that range (a markLine does not expand a scaled value axis). Pad so lines aren't flush to the edge.
  const bounds = [d.usl, d.lsl, d.nominal].filter((v): v is number => v != null);
  const nums = [...samples.map((s) => s.value), ...bounds];
  let yMin: number | undefined;
  let yMax: number | undefined;
  if (nums.length) {
    const lo = Math.min(...nums);
    const hi = Math.max(...nums);
    const span = hi - lo;
    const pad = span > 0 ? span * 0.08 : Math.max(Math.abs(hi) * 0.02, 0.5);
    yMin = Number((lo - pad).toFixed(dec));
    yMax = Number((hi + pad).toFixed(dec));
  }

  return {
    backgroundColor: 'transparent',
    grid: { left: 52, right: 18, top: 18, bottom: 30 },
    tooltip: {
      ...TOOLTIP_BASE,
      // Mockup-style rich tooltip: date · STT (· Cav | · Lô) on top, value below.
      formatter: (params: unknown) => {
        const p = Array.isArray(params) ? params[0] : params;
        const s = samples[(p as { dataIndex: number }).dataIndex];
        if (!s) return '';
        // Which lot a point belongs to is invisible on the x-axis (it plots date · STT), and a LOTNO-mode
        // point has no cavity to name it by — so show its lot instead, when the caller supplied one it
        // can vouch for. A CAV-mode point is already identified by its cavity.
        const origin = s.cav > 0 ? ` · Cav #${s.cav}` : s.lotLabel ? ` · Lô ${s.lotLabel}` : '';
        // Out-of-spec (NG) takes precedence over the near-limit "Sát NG" flag in the readout.
        const flag = !s.isOk ? ' · NG' : s.isWarn ? ' · Sát giới hạn' : '';
        return (
          `<b>${s.dateLabel} · STT ${s.seq}${origin}</b><br/>` +
          `Giá trị: <b>${s.value.toFixed(dec)}${unit}</b>${flag}`
        );
      },
    },
    xAxis: {
      type: 'category',
      data: samples.map((s) =>
        samples.length <= SEQ_ON_AXIS_MAX ? `${s.dateLabel} #${s.seq}` : s.dateLabel,
      ),
      ...AXIS_STYLE,
      axisLabel: { ...AXIS_LABEL_SM, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      scale: true,
      min: yMin,
      max: yMax,
      ...AXIS_STYLE,
      axisLabel: { ...AXIS_LABEL_SM, formatter: (v: number) => v.toFixed(dec) },
    },
    series: [
      {
        name: 'measured',
        type: 'line',
        data: samples.map((s) => s.value),
        showSymbol: true,
        // ECharts thins symbols out when the points get dense (`showAllSymbol: 'auto'`), which silently
        // swallows most of the NG/Sát NG dots — on a 172-sample chart only ~8 of 104 NG dots survived.
        // A flagged sample must never be hidden, so draw every symbol.
        showAllSymbol: true,
        // In `'point'` mode the base line carries no marker: the flagged readings get theirs from the
        // `flags` series below, drawn ABOVE the coloured strokes (a marker on this series would sit
        // under them and be cut through by the orange/red line).
        symbolSize: byPoint ? 0 : 5,
        smooth: false,
        lineStyle: { ...LINE_SHAPE, color: CHART_COLORS.accent, width: LINE_WIDTH },
        itemStyle: {
          // `'line'` mode: the point shows in/out-of-spec only (the △ lives on the line overlay).
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          color: (p: any) => (samples[p.dataIndex]?.isOk ? CHART_COLORS.accent : CHART_COLORS.danger),
        },
        markLine: {
          // ECharts rounds a markLine's POSITION (not just its label) to `precision` dp, default 2 —
          // a 0.097 LSL was drawn at 0.10. Spec bounds carry 3–4 dp, so keep them exact.
          precision: 10,
          silent: true,
          symbol: 'none',
          label: { fontSize: 10 },
          data: specLines,
        },
      },
      // Per-point overlay lines (IQC): Sát NG cam, NG đỏ. Drawn above the base line, below nothing else.
      ...(byPoint
        ? ([
            { key: 'warn', data: warnLine, color: WARN_LINE_COLOR },
            { key: 'ng', data: ngLine, color: CHART_COLORS.danger },
          ]
            .filter((s) => s.data.length > 0)
            .map((s) => ({
              name: `cav-${s.key}`,
              type: 'line' as const,
              data: s.data,
              showSymbol: false,
              connectNulls: false,
              smooth: false,
              silent: true, // the base series owns the tooltip
              // Same width as the base line: the colour alone flags the run — a thicker stroke read as
              // a heavy band and let the blue line peek out at its ends.
              lineStyle: { ...LINE_SHAPE, color: s.color, width: LINE_WIDTH },
              z: s.key === 'ng' ? 4 : 3,
            })))
        : []),
      // Markers for the flagged readings only (IQC), on top of every stroke. Shape carries the verdict
      // as well as colour (△ Sát NG / ■ NG — the QC sheet's own glyphs), so it never relies on hue
      // alone; a thin panel-coloured rim keeps neighbouring markers apart on a dense run.
      ...(byPoint
        ? [{
            name: 'flags',
            type: 'scatter' as const,
            silent: true, // the base series owns the tooltip
            z: 5,
            data: samples.flatMap((s, i) =>
              flagged(s)
                ? [{
                    value: [i, s.value],
                    symbol: s.isOk ? 'triangle' : 'rect',
                    symbolSize: s.isOk ? 8 : 6,
                    itemStyle: {
                      color: s.isOk ? WARN_LINE_COLOR : CHART_COLORS.danger,
                      borderColor: CHART_COLORS.panel,
                      borderWidth: 1,
                    },
                  }]
                : [],
            ),
          }]
        : []),
      ...(byPoint ? [] : [{
        // "Sát NG" overlay: same points, but only warn-lot samples carry a value (others null), so the
        // violet line draws only across a Sát NG lot's own points. Per-data-item lineStyle is ignored by
        // this ECharts build, so a null-gapped overlay series is the reliable way to recolour segments.
        name: 'warn',
        type: 'line' as const,
        data: samples.map((s) => (s.isWarn ? s.value : null)),
        showSymbol: false,
        connectNulls: false,
        smooth: false,
        silent: true, // the base series owns the tooltip; avoid duplicate axis entries
        lineStyle: { color: WARN_LINE_COLOR, width: 2.5 },
        z: 3,
      }]),
    ],
  };
}

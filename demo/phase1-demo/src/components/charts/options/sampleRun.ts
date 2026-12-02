import type { EChartsOption } from 'echarts';
import { CHART_COLORS, AXIS_STYLE, TOOLTIP_BASE, AXIS_LABEL_SM } from '../echartsTheme';

/** Colour of the line segments joining a "Sát NG" (△) lot's own points — orange (the "near-limit"
 *  warning tone). Spec lines (USL/LSL) use red instead, so the two never blur together. */
const WARN_LINE_COLOR = CHART_COLORS.warn; // orange

/** Above this many points the x-axis drops the "#STT" suffix so the (year-bearing) date labels stay
 *  legible — the STT is still in the tooltip. Below it, keep "#STT" to tell same-day samples apart. */
const SEQ_ON_AXIS_MAX = 30;

/** One measured value plotted as its own point on the run chart. */
export interface RunSample {
  /** x-axis category: date + sample sequence, e.g. "19/5 #2". */
  label: string;
  value: number;
  /** Grouping key only (the "Sát NG" unit is lot × CAV) — never rendered. Callers may put any stable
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
   *  caller: per-lot for OQC (`warnMode: 'line'`), per (lot × CAV) for IQC (`warnMode: 'point'`). */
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
   * - `'group'` (IQC): the flag is per (lot × CAV). That cavity's points turn orange (red when the
   *   cavity has an out-of-spec reading — NG outranks Sát NG), and consecutive ones are joined by a
   *   line of the same colour. Points that are not neighbours on the x-axis are never joined.
   */
  warnMode?: 'line' | 'group';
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
  const byGroup = d.warnMode === 'group';

  // Per-CAV overlay lines (IQC). The verdict is per (lot × CAV), but the JOINING LINE is only drawn
  // between samples that are ADJACENT on the x-axis — the axis runs lot → STT → CAV, so a cavity
  // measured once per STT has its samples spread apart, and joining them would draw long strokes
  // leaping over the other cavities' points (a red tangle on real data, where most groups hold 1–2
  // samples). A group with no adjacent pair therefore shows as coloured points only.
  // Each colour is ONE series of [xIndex, value] pairs; a '-' item ends the current stroke.
  const ngLine: (number | string)[][] = [];
  const warnLine: (number | string)[][] = [];
  /** Flagged samples that no coloured line reaches — a CAV measured once, or a point with no
   *  neighbour of its own CAV. They are the ONLY samples drawn as a dot: everywhere else the line
   *  already carries the colour, and a dot per sample just clutters a dense chart. */
  const soloDots = new Set<number>();
  if (byGroup) {
    const groups = new Map<string, number[]>();
    samples.forEach((s, i) => {
      const k = `${s.lotNo}#${s.cav}`;
      const g = groups.get(k);
      if (g) g.push(i); else groups.set(k, [i]);
    });
    for (const idx of groups.values()) {
      // NG outranks Sát NG: a CAV that went out of spec is read as NG, not as "near the limit".
      const ng = idx.some((i) => !samples[i].isOk);
      const target = ng ? ngLine : idx.some((i) => samples[i].isWarn) ? warnLine : null;
      if (!target) continue;
      let run: number[] = [];
      const flush = () => {
        if (run.length >= 2) {
          for (const i of run) target.push([i, samples[i].value]);
          target.push([run[run.length - 1], '-']);
        } else {
          for (const i of run) soloDots.add(i); // no segment to colour → keep it as a dot
        }
        run = [];
      };
      for (const i of idx) {
        if (run.length && i !== run[run.length - 1] + 1) flush();
        run.push(i);
      }
      flush();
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
        // In `'group'` mode the colour rides the lines, so points carry no dot — except a flagged
        // sample that no line reaches (a CAV measured once), which would otherwise vanish entirely.
        symbolSize: byGroup
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ? (_v: unknown, p: any) => (soloDots.has(p.dataIndex) ? 6 : 0)
          : 5,
        // Shape encodes the verdict as well as colour (△ Sát NG / ■ NG — the glyphs the QC sheet
        // itself uses), so the two never rely on hue alone. Dense clusters stay countable.
        symbol: byGroup
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ? (_v: unknown, p: any) => (samples[p.dataIndex]?.isOk ? 'triangle' : 'rect')
          : 'circle',
        smooth: false,
        lineStyle: { color: CHART_COLORS.accent, width: 1.5 },
        itemStyle: {
          // In `'line'` mode the point shows in/out-of-spec only (the △ lives on the line overlay).
          // In `'group'` mode it also carries △: NG (đỏ) outranks Sát NG (cam) outranks OK.
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          color: (p: any) => {
            const s = samples[p.dataIndex];
            if (!s?.isOk) return CHART_COLORS.danger;
            return byGroup && s.isWarn ? WARN_LINE_COLOR : CHART_COLORS.accent;
          },
          // A background-coloured halo keeps neighbouring markers from fusing into one blob, and the
          // slight transparency lets an overlap read as denser rather than as a single mark.
          borderColor: CHART_COLORS.panel,
          borderWidth: byGroup ? 1 : 0,
          opacity: byGroup ? 0.85 : 1,
        },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { fontSize: 10 },
          data: specLines,
        },
      },
      // Per-CAV group lines (IQC): Sát NG cam, NG đỏ. Drawn above the base line, below nothing else.
      ...(byGroup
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
              lineStyle: { color: s.color, width: 2.5 },
              z: s.key === 'ng' ? 4 : 3, // NG on top where a CAV is both
            })))
        : []),
      ...(byGroup ? [] : [{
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

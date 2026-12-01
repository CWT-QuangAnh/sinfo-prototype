package com.smtv.dashboard.common.export;

import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.stats.HistogramBin;

import java.util.List;

/** Chart-ready data for one dimension of an exported lot: numeric samples in measurement order
 *  (cavityNo, then measureSeq), the per-sample verdict parallel to {@code values} (OK/WARN/NG, or
 *  null when unjudgeable — drives the coloured NG/sát-NG MARKERS on the run chart), the per-sample
 *  LINE verdict ({@code lineVerdicts}, also parallel to {@code values}: WARN/NG where a run of a
 *  flagged cavity/lot should tint the joining line, else null — mirrors the web SPC "per (lot × CAV)"
 *  colouring), the data-framed histogram bins, and the drawing spec (nominal + absolute LSL/USL
 *  window; either bound null for one-sided specs — MAX / 0/-X callouts), plus {@code cpkHistory} —
 *  this dimension's per-lot Cpk from the exported lot backwards through its earlier lots (oldest →
 *  newest, the exported lot last), empty when there is no history to chart. Dimensions with zero
 *  numeric samples are never built.
 *
 *  <p>{@code perPointFlags} (IQC) switches the run chart to the web pane's {@code warnMode:'point'}:
 *  only flagged readings carry a marker (△ Sát NG, ■ NG), the measured line itself is markerless, and
 *  a segment is tinted only when BOTH x-axis neighbours are flagged — red when both are NG, else
 *  orange. {@code lineVerdicts} is then the per-sample verdict itself. When false (OQC / IPQC) the
 *  run keeps the per-lot/item tinting and a circle on every reading. */
public record DimensionChartData(
    String dimensionCode,
    String dimensionName,
    String toleranceRaw,
    String unit,
    Double lsl,
    Double usl,
    Double nominal,
    List<Double> values,
    List<Judgment> verdicts,
    List<Judgment> lineVerdicts,
    List<HistogramBin> bins,
    List<CpkPoint> cpkHistory,
    boolean perPointFlags
) {}

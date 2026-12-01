package com.smtv.dashboard.iqc.api.dto;

import com.smtv.dashboard.iqc.stats.SpcResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Cross-lot SPC trend for one (component, dimension): the per-lot mean and Cpk over the lot's whole
 * measured history (oldest → newest). Backs the X̄-chart ("trung bình theo lô") and the
 * Cpk-over-time chart, which the single-lot SPC endpoint cannot feed. Capability stats are computed
 * backend-side (SpcStats) so the browser never recomputes Cpk — same authority as the histogram.
 */
public record SpcTrendDto(
    String componentCode,
    String dimensionCode,
    BigDecimal nominal,
    BigDecimal lsl,            // tolerance lower bound (toleranceMin)
    BigDecimal usl,            // tolerance upper bound (toleranceMax)
    String unit,
    // True when the plotted lots were NOT all graded by the same tolerance window — the customer can
    // tighten a drawing mid-history, and then the Cpk line measures capability against a moving target
    // while the band below fits only the newest lots. Surfaced so the reader is told, not left to infer.
    boolean specVaries,
    List<Point> points,
    // Aggregate capability + histogram over EVERY sample in the range — feeds the KPI cards and the
    // distribution histogram so both track the selected period (not a single lot).
    SpcResult overall
) {
    /** One lot's roll-up for the dimension. {@code n} samples → {@code mean} and {@code cpk}. */
    public record Point(String lotNo, LocalDate date, int n, double mean, Double cpk) {}
}

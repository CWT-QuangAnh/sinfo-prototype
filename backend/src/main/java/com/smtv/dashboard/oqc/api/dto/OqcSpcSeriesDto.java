package com.smtv.dashboard.oqc.api.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * Multi-lot SPC timeline for the X̄ / Cpk charts: one {@link LotPoint} per in-scope lot, plus the
 * grand mean and ±3σ control limits (pooled population σ, decision §3/§5). An empty {@code lots}
 * list is the honest empty-state when fewer than two lots carry numeric samples — a one-point
 * control chart is meaningless.
 */
public record OqcSpcSeriesDto(
    List<LotPoint> lots,
    double grandMean,
    double ucl,
    double lcl
) {
    public record LotPoint(String lotNo, LocalDate date, double mean, Double cpk) {}
}

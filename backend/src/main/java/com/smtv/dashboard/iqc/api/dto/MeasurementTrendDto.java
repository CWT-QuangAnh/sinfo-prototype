package com.smtv.dashboard.iqc.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record MeasurementTrendDto(
    String componentCode,
    String dimensionCode,
    BigDecimal nominal,
    BigDecimal toleranceMin,
    BigDecimal toleranceMax,
    String unit,
    int cavityCount,
    List<LotSeries> lots
) {
    /**
     * One lot's samples for the charted dimension. {@code warn} = the inspector marked this dimension
     * "Sát NG" (△/WARN) in this lot — IQC reads the persisted per-dimension verdict, OQC rolls up any
     * per-sample WARN in the dimension. The SPC run chart colours a warn lot's points distinctly.
     */
    public record LotSeries(String lotNo, LocalDate date, boolean warn, List<Point> points) {}
    public record Point(int seq, List<CavityValue> cavities) {}
    /**
     * review #3: cavityNo carried explicitly so cavities align across lots even when a reading is missing.
     *
     * <p>{@code lotNo} is the sample's OWN lot number (from {@code iqc_measurements.lot_no}), which is
     * what the lot-detail matrix shows. It is NOT the same as {@link LotSeries#lotNo()}: an
     * {@code iqc_lots} row is keyed by (component, inspection date), so its lot_no is the joined list of
     * every lot measured that day. The run chart groups its "Sát NG" colouring by real lot, so it needs
     * this one. Null for rows ingested before the column existed — callers fall back to the series lot.
     */
    public record CavityValue(int cavityNo, BigDecimal value, boolean isOk, String lotNo) {}
}

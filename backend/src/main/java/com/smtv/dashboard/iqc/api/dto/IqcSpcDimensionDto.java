package com.smtv.dashboard.iqc.api.dto;

import java.math.BigDecimal;

/**
 * One selectable SPC dimension for a component's "VỊ TRÍ · MỤC ĐO" dropdown. Aggregated across ALL of
 * the component's lots (not just the newest), deduped by {@code dimensionCode}. {@code drawingDimId} is
 * a representative version id — the SPC/trend endpoints resolve every version sharing the code, so any
 * one id spans the full history. {@code pair} marks min/max-pair positions (the FE shows a side toggle).
 */
public record IqcSpcDimensionDto(
    Long drawingDimId,
    String dimensionCode,
    String dimensionName,  // nullable — from iqc_dimension_results
    BigDecimal nominal,    // nullable
    BigDecimal toleranceMin,
    BigDecimal toleranceMax,
    String unit,           // nullable
    boolean pair
) {}

package com.smtv.dashboard.oqc.api.dto;

import java.math.BigDecimal;

/** One selectable SPC dimension for a component (numeric/toleranced drawing dimension). */
public record OqcDimensionSummaryDto(
    Long dimensionId,
    String dimensionCode,
    BigDecimal nominal,
    BigDecimal toleranceMin,
    BigDecimal toleranceMax,
    String unit
) {}

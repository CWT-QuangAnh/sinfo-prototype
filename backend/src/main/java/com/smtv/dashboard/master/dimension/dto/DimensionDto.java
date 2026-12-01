package com.smtv.dashboard.master.dimension.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** API representation of a drawing dimension. {@code version} is the business revision label;
 * {@code rowVersion} is the optimistic-lock counter the client echoes on update. */
public record DimensionDto(
    Long id,
    Long componentId,
    String dimensionCode,
    String dimensionType,
    Integer cavityCount,
    BigDecimal nominal,
    BigDecimal toleranceMin,
    BigDecimal toleranceMax,
    String unit,
    String version,
    LocalDate effectiveFrom,
    LocalDate effectiveTo,
    String notes,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer rowVersion
) {}

package com.smtv.dashboard.master.dimension.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Update payload for a drawing dimension. {@code dimensionCode} and the business {@code version}
 * label (the composite-key parts) are immutable; {@code rowVersion} is the optimistic-lock counter
 * the client must echo. The tolerance ordering is re-checked in the service.
 */
public record UpdateDimensionRequest(
    @NotBlank @Size(max = 30) String dimensionType,
    @Min(1) @Max(16) Integer cavityCount,
    @NotNull BigDecimal nominal,
    @NotNull BigDecimal toleranceMin,
    @NotNull BigDecimal toleranceMax,
    @Size(max = 10) String unit,
    LocalDate effectiveTo,
    @Size(max = 500) String notes,
    @NotBlank String status,
    @NotNull Integer rowVersion
) {}

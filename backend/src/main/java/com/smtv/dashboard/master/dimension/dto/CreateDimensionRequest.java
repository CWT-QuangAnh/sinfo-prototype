package com.smtv.dashboard.master.dimension.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Create payload for a drawing dimension under a component. {@code cavityCount} defaults to 1
 * (max 16). {@code version} is the business revision label (defaulted to {@code Rev1} in the
 * service when absent), part of the composite unique key. The tolerance ordering is checked in the
 * service.
 */
public record CreateDimensionRequest(
    @NotBlank @Size(max = 50) String dimensionCode,
    @NotBlank @Size(max = 30) String dimensionType,
    @Min(1) @Max(16) Integer cavityCount,
    @NotNull BigDecimal nominal,
    @NotNull BigDecimal toleranceMin,
    @NotNull BigDecimal toleranceMax,
    @Size(max = 10) String unit,
    @Size(max = 20) String version,
    @NotNull LocalDate effectiveFrom,
    LocalDate effectiveTo,
    @Size(max = 500) String notes
) {}

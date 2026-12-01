package com.smtv.dashboard.ph.settings;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

/**
 * pH alert bounds payload for {@code GET/PUT /api/settings/ph-thresholds}. STP and WWTP carry
 * independent bounds; both are clamped to the 0–14 pH scale at the validation boundary.
 */
public record PhThresholdsDto(
        @NotNull @DecimalMin("0.0") @DecimalMax("14.0") BigDecimal stpMin,
        @NotNull @DecimalMin("0.0") @DecimalMax("14.0") BigDecimal stpMax,
        @NotNull @DecimalMin("0.0") @DecimalMax("14.0") BigDecimal wwtpMin,
        @NotNull @DecimalMin("0.0") @DecimalMax("14.0") BigDecimal wwtpMax
) {
}

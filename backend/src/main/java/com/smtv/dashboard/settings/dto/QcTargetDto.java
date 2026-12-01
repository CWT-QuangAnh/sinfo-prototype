package com.smtv.dashboard.settings.dto;

import com.smtv.dashboard.settings.entity.ComparisonOperator;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

import java.math.BigDecimal;

/**
 * QC targets payload for {@code GET/PUT /api/settings/targets}. Percentage fields are clamped to
 * 0–100 at the validation boundary; the count fields are non-negative.
 */
public record QcTargetDto(
        @NotNull @PositiveOrZero Integer claimTarget,
        @NotNull @PositiveOrZero Integer qualityInfoTarget,
        @NotNull @PositiveOrZero Integer cooperationTarget,
        @NotNull @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal btclMaxDefectRate,
        @NotNull @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal iqcOkTarget,
        @NotNull @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal oqcOkTarget,
        @NotNull @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal ipqcTarget,
        @NotNull ComparisonOperator claimTargetOp,
        @NotNull ComparisonOperator qualityInfoTargetOp,
        @NotNull ComparisonOperator cooperationTargetOp,
        @NotNull ComparisonOperator btclMaxDefectRateOp,
        @NotNull ComparisonOperator iqcOkTargetOp,
        @NotNull ComparisonOperator oqcOkTargetOp,
        @NotNull ComparisonOperator ipqcTargetOp
) {
}

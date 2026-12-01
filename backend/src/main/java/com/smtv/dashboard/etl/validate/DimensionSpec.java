package com.smtv.dashboard.etl.validate;

import java.math.BigDecimal;

/**
 * The tolerance window for one drawing dimension, resolved from {@code drawing_dimensions}.
 * Used to recompute OK/NG from a measured value (never trust cached Excel verdicts) and to flag
 * the 80% "cận NG" warn band.
 */
public record DimensionSpec(BigDecimal nominal, BigDecimal tolMin, BigDecimal tolMax) {}

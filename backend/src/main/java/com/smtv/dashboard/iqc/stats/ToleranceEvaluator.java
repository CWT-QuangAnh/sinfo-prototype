package com.smtv.dashboard.iqc.stats;

import java.math.BigDecimal;

/** Per-sample pass/fail against an inclusive [min,max] tolerance window. Pure; no Spring. */
public final class ToleranceEvaluator {

    private ToleranceEvaluator() {}

    public static boolean isOk(BigDecimal value, BigDecimal min, BigDecimal max) {
        if (value == null || min == null || max == null) {
            return false;
        }
        return value.compareTo(min) >= 0 && value.compareTo(max) <= 0;
    }

    /**
     * Like {@link #isOk} but returns {@code null} (indeterminate) instead of {@code false} when the
     * sample is non-numeric ({@code value == null}) or the dimension has no tolerance window
     * ({@code min}/{@code max == null}, e.g. an orphan/untoleranced position). Callers rendering a
     * per-sample pass/fail must use this so an absent spec never fabricates an NG (G16, Rule 12).
     */
    public static Boolean isOkOrNull(BigDecimal value, BigDecimal min, BigDecimal max) {
        if (value == null || min == null || max == null) {
            return null;
        }
        return isOk(value, min, max);
    }
}

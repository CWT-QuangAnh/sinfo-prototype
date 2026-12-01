package com.smtv.dashboard.etl.validate;

import com.smtv.dashboard.etl.source.RawReading;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/**
 * Normalizes each reading to OK/NG/WARN. Precedence (most authoritative first):
 * <ol>
 *   <li>explicit ✗ (×) → NG always — an inspector's reject is final;</li>
 *   <li>a numeric value + a {@link DimensionSpec} → recompute from tolerance (never trust cached
 *       Excel verdicts): outside [min,max] → NG; within the outer 20% of either half-window →
 *       WARN ("cận NG"); otherwise OK;</li>
 *   <li>fall back to the raw symbol (○→OK, △→WARN, ×→NG); unknown/blank → OK.</li>
 * </ol>
 */
@Component
public class ReadingValidator {

    /** Fraction of the half-window beyond which a value is "cận NG". 0.8 ⇒ outer 20% warns. */
    private static final BigDecimal WARN_FRACTION = new BigDecimal("0.8");

    public ValidatedReading validate(RawReading r, DimensionSpec spec) {
        return new ValidatedReading(r, judge(r, spec));
    }

    private Judgment judge(RawReading r, DimensionSpec spec) {
        if ("×".equals(r.rawJudgment())) {
            return Judgment.NG;
        }
        if (r.value() != null && spec != null) {
            return byTolerance(r.value(), spec);
        }
        return bySymbol(r.rawJudgment());
    }

    private Judgment bySymbol(String symbol) {
        if ("×".equals(symbol)) return Judgment.NG;
        if ("△".equals(symbol)) return Judgment.WARN;
        return Judgment.OK; // ○, null, or unknown
    }

    private Judgment byTolerance(BigDecimal value, DimensionSpec s) {
        if (value.compareTo(s.tolMin()) < 0 || value.compareTo(s.tolMax()) > 0) {
            return Judgment.NG;
        }
        BigDecimal upperHalf = s.tolMax().subtract(s.nominal());
        BigDecimal lowerHalf = s.nominal().subtract(s.tolMin());
        BigDecimal upperWarn = s.nominal().add(upperHalf.multiply(WARN_FRACTION));
        BigDecimal lowerWarn = s.nominal().subtract(lowerHalf.multiply(WARN_FRACTION));
        if (value.compareTo(upperWarn) > 0 || value.compareTo(lowerWarn) < 0) {
            return Judgment.WARN;
        }
        return Judgment.OK;
    }
}

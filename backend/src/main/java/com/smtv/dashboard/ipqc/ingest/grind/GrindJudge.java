package com.smtv.dashboard.ipqc.ingest.grind;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pure evaluator turning measured GRIND values into a mark (spec §5): values are rounded to
 * 3 decimals HALF_UP, then NG if outside [MIN, MAX], WARN if inside the 10% check bands at
 * either end, else OK. All comparisons are {@link BigDecimal} so raw Excel float noise
 * (0.10000000000000053) cannot flip a verdict.
 */
public final class GrindJudge {

    private static final int SCALE = 3;
    private static final BigDecimal CHECK_BAND = new BigDecimal("0.1");
    private static final Pattern SPEC = Pattern.compile(
            "^\\s*(\\d+(?:\\.\\d+)?)\\s*(?:[～〜~-]\\s*(\\d+(?:\\.\\d+)?))?\\s*$");

    private GrindJudge() {}

    /** Inclusive spec limits; CHD/CHT are the 10% check thresholds inside MIN/MAX. */
    public record GrindSpec(BigDecimal min, BigDecimal max) {
        /** One-sided specs (MIN = 0, e.g. "0.1") have no lower warning band: file shows CHD 0. */
        public BigDecimal chd() {
            if (min.signum() == 0) {
                return min;
            }
            return min.add(max.subtract(min).multiply(CHECK_BAND));
        }

        public BigDecimal cht() {
            return max.subtract(max.subtract(min).multiply(CHECK_BAND));
        }
    }

    public enum Mark {
        OK("OK"), WARN("WARN"), NG("NG");

        private final String verdict;

        Mark(String verdict) {
            this.verdict = verdict;
        }

        public String verdict() {
            return verdict;
        }

        /** Maps the workbook symbol (○ / △ / X / ×) to a mark; unknown or null gives null. */
        public static Mark ofSymbol(String symbol) {
            if (symbol == null) {
                return null;
            }
            return switch (symbol.strip()) {
                case "○" -> OK;
                case "△" -> WARN;
                case "X", "×" -> NG;
                default -> null;
            };
        }
    }

    /** "0.1" means [0, 0.1]; "a～b", "a~b", "a-b" mean [a, b]; blank or garbage is empty. */
    public static Optional<GrindSpec> parseSpec(String cellText) {
        if (cellText == null) {
            return Optional.empty();
        }
        Matcher m = SPEC.matcher(cellText);
        if (!m.matches()) {
            return Optional.empty();
        }
        BigDecimal first = new BigDecimal(m.group(1));
        if (m.group(2) == null) {
            return Optional.of(new GrindSpec(BigDecimal.ZERO, first));
        }
        return Optional.of(new GrindSpec(first, new BigDecimal(m.group(2))));
    }

    public static Mark judge(List<BigDecimal> values, GrindSpec spec) {
        BigDecimal chd = spec.chd();
        BigDecimal cht = spec.cht();
        boolean warn = false;
        for (BigDecimal raw : values) {
            BigDecimal v = raw.setScale(SCALE, RoundingMode.HALF_UP);
            if (v.compareTo(spec.min()) < 0 || v.compareTo(spec.max()) > 0) {
                return Mark.NG;
            }
            if (v.compareTo(chd) < 0 || v.compareTo(cht) > 0) {
                warn = true;
            }
        }
        return warn ? Mark.WARN : Mark.OK;
    }

    /** Worst of the non-null marks (NG over WARN over OK); null when there are none. */
    public static Mark worst(Collection<Mark> marks) {
        return marks.stream().filter(Objects::nonNull)
                .max((a, b) -> Integer.compare(a.ordinal(), b.ordinal())).orElse(null);
    }
}

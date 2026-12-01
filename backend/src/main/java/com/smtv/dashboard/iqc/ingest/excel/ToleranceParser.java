package com.smtv.dashboard.iqc.ingest.excel;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Parses Excel tolerance strings into an absolute [min,max] window around a nominal.
 *  Not on the b-iqc-parse runtime path (the verdict is taken verbatim from the sheet — D-IQC-1);
 *  it justifies the fixture seed's tolerance values and is the b-iqc-ui SPC/Cpk surface. */
public final class ToleranceParser {
    private ToleranceParser() {}

    public record Window(BigDecimal min, BigDecimal max) {}

    private static final Pattern SYMMETRIC =
        Pattern.compile("^[±\\+\\-/\\s]*?±\\s*([0-9.]+)$");
    // Two signed deviations "dev1 / dev2" (each sign optional, defaulting to +), tolerant of spaces:
    // "+0.02/ -0.03", "+0.3 / -0.1", "+0/-0.1", and — crucially — same-sign pairs the old +first/-second
    // form missed: "-0.03/-0.15" (negative-allowance shaft) and "+0.15/+0.03". Each deviation is added to
    // the nominal and the two results ordered, so the window is correct regardless of sign or write order.
    private static final Pattern SIGNED_PAIR =
        Pattern.compile("^\\s*([+-]?)\\s*([0-9.]+)\\s*/\\s*([+-]?)\\s*([0-9.]+)\\s*$");

    // A limits-only "Kích thước" cell "GHD~GHT" ("0.097~0.113", also full-width "～"): the drawing gives
    // the two acceptance limits directly and no basic size, so the tolerance cell is left blank.
    private static final Pattern RANGE =
        Pattern.compile("^[φΦϕФ⌀∅\\s]*([0-9]*\\.?[0-9]+)\\s*[~～]\\s*([0-9]*\\.?[0-9]+)\\s*$");

    /** Window from a "GHD~GHT" range cell (bounds ordered), or empty when the cell is not that form. */
    public static Optional<Window> parseRange(String raw) {
        if (raw == null) return Optional.empty();
        Matcher m = RANGE.matcher(raw.trim());
        if (!m.matches()) return Optional.empty();
        BigDecimal a = new BigDecimal(m.group(1));
        BigDecimal b = new BigDecimal(m.group(2));
        return Optional.of(new Window(a.min(b), a.max(b)));
    }

    public static Optional<Window> parse(String raw, BigDecimal nominal) {
        if (raw == null || nominal == null) return Optional.empty();
        String s = raw.trim();

        // "MAX": a one-sided upper spec. The "Kích thước" cell value IS the upper limit (USL), and the
        // characteristic is a non-negative geometric deviation (độ đồng trục/độ rung), so the acceptance
        // window floors at 0 → [0, value]. The caller records target nominal = 0 for these.
        if (s.equalsIgnoreCase("MAX")) {
            return Optional.of(new Window(BigDecimal.ZERO, nominal));
        }

        Matcher sym = SYMMETRIC.matcher(s);
        if (sym.matches()) {
            BigDecimal t = new BigDecimal(sym.group(1));
            return Optional.of(new Window(nominal.subtract(t), nominal.add(t)));
        }
        Matcher pair = SIGNED_PAIR.matcher(s);
        if (pair.matches()) {
            BigDecimal a = nominal.add(signed(pair.group(1), pair.group(2)));
            BigDecimal b = nominal.add(signed(pair.group(3), pair.group(4)));
            return Optional.of(new Window(a.min(b), a.max(b)));
        }
        return Optional.empty();
    }

    /** A deviation with its (optional) leading sign; a missing/`+` sign is positive, `-` is negative. */
    private static BigDecimal signed(String sign, String magnitude) {
        BigDecimal m = new BigDecimal(magnitude);
        return "-".equals(sign) ? m.negate() : m;
    }
}

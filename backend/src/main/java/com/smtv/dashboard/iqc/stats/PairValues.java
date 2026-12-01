package com.smtv.dashboard.iqc.stats;

import com.smtv.dashboard.iqc.entity.IqcMeasurement;

import java.math.BigDecimal;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Projects an {@link IqcMeasurement} to the single numeric value the SPC charts should plot for a
 * chosen {@link MeasureSide}. Some positions record each sample as a "min/max" pair (e.g. inner-diameter
 * out-of-roundness "6.04/6.08"), which DEV-4 preserves verbatim in {@code value_text} with a NULL numeric
 * {@code value}. This helper turns that pair into one number per side. A plain scalar returns the same
 * number for either side, so scalar dimensions are unaffected by the side selection. Pure; no Spring.
 */
public final class PairValues {

    private PairValues() {}

    /** A "number / number" pair, allowing comma or dot decimals and surrounding whitespace. */
    private static final Pattern PAIR =
        Pattern.compile("^\\s*([-+]?\\d+(?:[.,]\\d+)?)\\s*/\\s*([-+]?\\d+(?:[.,]\\d+)?)\\s*$");

    /** True when {@code valueText} is a parseable min/max pair (not "OK"/"NG"/blank/other). */
    public static boolean isPair(String valueText) {
        return valueText != null && PAIR.matcher(valueText).matches();
    }

    /**
     * The numeric value of {@code m} for {@code side}, or {@code null} when the sample is neither a plain
     * scalar nor a parseable pair (e.g. visual "OK"/"NG") — such rows are skipped by SPC, exactly as today.
     */
    public static Double sideValue(IqcMeasurement m, MeasureSide side) {
        if (m == null) return null;
        if (m.getValue() != null) {
            return m.getValue().doubleValue();
        }
        String text = m.getValueText();
        if (text == null) return null;
        Matcher mt = PAIR.matcher(text);
        if (!mt.matches()) return null;
        double a = parse(mt.group(1));
        double b = parse(mt.group(2));
        // min/max rather than left/right so an occasionally-reversed entry still lands on the right side.
        return side == MeasureSide.MAX ? Math.max(a, b) : Math.min(a, b);
    }

    /**
     * Every numeric reading a sample contributes to grading: the scalar itself, or BOTH ends of a
     * min/max pair. A pair cell is ONE measured point recorded as TWO readings (đo hai phương), and the
     * customer judges that point by the worse of the two — so both must reach the evaluator, or a point
     * whose other end is out of tolerance would publish as OK.
     *
     * @return [value] for a scalar, [min, max] for a pair, empty when nothing is gradeable (visual
     *         "OK"/"NG", blank) — empty is "cannot judge", never a pass (Rule 12).
     */
    public static List<BigDecimal> gradableValues(BigDecimal value, String valueText) {
        if (value != null) return List.of(value);
        if (valueText == null) return List.of();
        Matcher mt = PAIR.matcher(valueText);
        if (!mt.matches()) return List.of();
        BigDecimal a = decimal(mt.group(1));
        BigDecimal b = decimal(mt.group(2));
        // min first so callers that report a side see a stable ordering even on a reversed entry.
        return a.compareTo(b) <= 0 ? List.of(a, b) : List.of(b, a);
    }

    private static double parse(String s) {
        return Double.parseDouble(s.replace(',', '.'));
    }

    private static BigDecimal decimal(String s) {
        return new BigDecimal(s.replace(',', '.'));
    }
}

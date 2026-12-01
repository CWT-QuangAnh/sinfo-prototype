package com.smtv.dashboard.iqc.stats;

import com.smtv.dashboard.etl.validate.Judgment;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * Grades a measurement against the drawing tolerance per the customer standard
 * "Tiêu chuẩn đánh giá giá trị đo theo dung sai bản vẽ":
 *
 * <pre>
 *   Giá trị dung sai = GHT - GHD          (upper limit minus lower limit)
 *   CBT = GHT - dung sai*10%              → above it, still inside tolerance: cảnh báo (△)
 *   CBD = GHD + dung sai*10%              → below it, still inside tolerance: cảnh báo (△)
 * </pre>
 *
 * so the OK (○) window is always the middle 80% of the tolerance, and anything outside
 * [GHD, GHT] is NG (×). Thresholds are inclusive on the OK side, matching the verdict tables
 * in the standard (e.g. 29 ±0.1 → OK 28.92~29.08, cảnh báo 28.90~28.919 or 29.081~29.10).
 *
 * <p>Note that "dung sai" is the width of the window, i.e. upper minus lower — <em>not</em> the sum
 * of the two allowances. The two agree whenever the lower allowance is negative, which is the
 * common case, but diverge for a spec such as {@code 0.63 +0.07/+0.04} where both are positive.
 *
 * <p>Pure; no Spring. Mirrors {@code frontend/src/components/common/specVerdict.ts}.
 */
public final class SpecVerdictEvaluator {

    /** Fraction of the tolerance reserved as a warning band at each end. */
    private static final BigDecimal WARN_BAND = new BigDecimal("0.1");

    private SpecVerdictEvaluator() {}

    /**
     * @return the verdict for one sample, or {@code null} when it cannot be judged — a non-numeric
     *         sample, a dimension with no tolerance window, or a degenerate window. Callers must
     *         not read {@code null} as a pass (Rule 12).
     */
    public static Judgment evaluate(BigDecimal value, BigDecimal min, BigDecimal max) {
        if (value == null || min == null || max == null) {
            return null;
        }
        // A zero lower limit means the callout is one-sided (a "MAX 0.5" stored as [0, 0.5]) rather
        // than a genuine GHD, so only the upper end is graded — otherwise a near-perfect reading
        // would warn. Mirrors specVerdict.ts.
        BigDecimal lower = min.signum() == 0 ? null : min;

        BigDecimal tolerance = max.subtract(min);
        if (tolerance.signum() <= 0) {
            return null;
        }
        if (value.compareTo(max) > 0 || (lower != null && value.compareTo(lower) < 0)) {
            return Judgment.NG;
        }
        BigDecimal band = tolerance.multiply(WARN_BAND);
        if (value.compareTo(max.subtract(band)) > 0
                || (lower != null && value.compareTo(lower.add(band)) < 0)) {
            return Judgment.WARN;
        }
        return Judgment.OK;
    }

    /** Mã lỗi: NG dưới giới hạn dưới (GHD). */
    public static final int CODE_NG_MIN = 201;
    /** Mã lỗi: NG trên giới hạn trên (GHT). */
    public static final int CODE_NG_MAX = 202;
    /** Mã lỗi: sát giới hạn dưới (△) — trong dung sai nhưng dưới CBD. */
    public static final int CODE_WARN_MIN = 211;
    /** Mã lỗi: sát giới hạn trên (△) — trong dung sai nhưng trên CBT. */
    public static final int CODE_WARN_MAX = 212;

    /**
     * Classifies a sample into the Log-tab error code, i.e. the verdict PLUS which end of the window
     * it breached — the side is what tells the reader whether the part runs big or small, so it may
     * not be dropped. Uses the same thresholds as {@link #evaluate}.
     *
     * @return 201/202/211/212, or {@code null} when the sample is OK or cannot be judged (non-numeric
     *         sample, no window, degenerate window) — {@code null} is "no row", never a pass claim.
     */
    public static Integer defectCode(BigDecimal value, BigDecimal min, BigDecimal max) {
        Judgment j = evaluate(value, min, max);
        if (j == null || j == Judgment.OK) {
            return null;
        }
        // Same one-sided rule as evaluate(): a zero lower limit is the absence of a GHD, so a sample
        // can only have breached the upper end there.
        BigDecimal lower = min.signum() == 0 ? null : min;
        if (j == Judgment.NG) {
            return value.compareTo(max) > 0 ? CODE_NG_MAX : CODE_NG_MIN;
        }
        BigDecimal band = max.subtract(min).multiply(WARN_BAND);
        boolean nearMin = lower != null && value.compareTo(lower.add(band)) < 0;
        return nearMin ? CODE_WARN_MIN : CODE_WARN_MAX;
    }

    /**
     * Verdict for one measured POINT, which may be recorded either as a scalar or as a "min/max" pair in
     * a single cell ("10.19/10.21" — đo hai phương).
     *
     * <p>A pair is judged on BOTH readings but by a BINARY rule — {@code OK} inside [GHD, GHT], {@code NG}
     * as soon as either reading leaves it, never {@code WARN}. The warning band exists to flag a single
     * reading drifting toward a limit; a pair already IS the spread of the position and is routinely
     * written right at the acceptance limits, so the band would only paint whole columns orange. A scalar
     * keeps the 80%-window standard of {@link #evaluate}.
     *
     * @return {@code null} when the cell carries no gradeable reading (visual "OK"/"NG", blank, or no
     *         tolerance window) — callers must not read {@code null} as a pass (Rule 12).
     */
    public static Judgment evaluateSample(BigDecimal value, String valueText,
                                          BigDecimal min, BigDecimal max) {
        if (value != null) {
            return evaluate(value, min, max);
        }
        List<BigDecimal> pair = PairValues.gradableValues(null, valueText);
        return pair.isEmpty() ? null
            : worst(pair.stream().map(v -> evaluateWithinTolerance(v, min, max)).toList());
    }

    /**
     * Binary in/out-of-tolerance grade — no warning band. This is how a min/max pair cell is judged; see
     * {@link #evaluateSample}.
     *
     * @return OK, NG, or {@code null} when there is no usable window.
     */
    private static Judgment evaluateWithinTolerance(BigDecimal value, BigDecimal min, BigDecimal max) {
        if (value == null || min == null || max == null || max.compareTo(min) <= 0) {
            return null;
        }
        // Same one-sided rule as evaluate(): a zero lower limit is the absence of a GHD, not a real one.
        BigDecimal lower = min.signum() == 0 ? null : min;
        boolean out = value.compareTo(max) > 0 || (lower != null && value.compareTo(lower) < 0);
        return out ? Judgment.NG : Judgment.OK;
    }

    /**
     * Log-tab codes for one measured point. A min/max pair can breach on both ends at once (small on one
     * phương, big on the other), which is two distinct problems, so this returns a set rather than the
     * single code {@link #defectCode} gives a scalar. A pair yields NG codes only (201/202) — it has no
     * sát-giới-hạn state, per {@link #evaluateSample}.
     *
     * @return the breached codes in ascending order, empty when the point is OK or cannot be judged.
     */
    public static Set<Integer> defectCodes(BigDecimal value, String valueText,
                                           BigDecimal min, BigDecimal max) {
        Set<Integer> codes = new TreeSet<>();
        if (value != null) {
            Integer code = defectCode(value, min, max);
            if (code != null) codes.add(code);
            return codes;
        }
        for (BigDecimal v : PairValues.gradableValues(null, valueText)) {
            if (evaluateWithinTolerance(v, min, max) == Judgment.NG) {
                codes.add(v.compareTo(max) > 0 ? CODE_NG_MAX : CODE_NG_MIN);
            }
        }
        return codes;
    }

    /**
     * Rolls already-judged points up into the verdict shown for a column: any NG makes it NG, otherwise
     * any warning makes it a warning, otherwise OK. Points that could not be judged are skipped.
     *
     * @return {@code null} when nothing could be judged, so the caller can fall back to the sheet's own
     *         glyph instead of publishing a fabricated OK.
     */
    public static Judgment worst(Collection<Judgment> judgments) {
        if (judgments == null || judgments.isEmpty()) {
            return null;
        }
        Judgment worst = null;
        for (Judgment j : judgments) {
            if (j == null) continue;
            if (j == Judgment.NG) return Judgment.NG;
            if (worst == null || j == Judgment.WARN) worst = j;
        }
        return worst;
    }
}

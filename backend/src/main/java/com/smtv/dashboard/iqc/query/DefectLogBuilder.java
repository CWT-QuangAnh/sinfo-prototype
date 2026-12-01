package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.iqc.api.dto.CavitySampleDto;
import com.smtv.dashboard.iqc.api.dto.DefectDto;
import com.smtv.dashboard.iqc.api.dto.DimensionBlockDto;
import com.smtv.dashboard.iqc.stats.SpecVerdictEvaluator;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * Derives the "Hiện Tượng / Mã lỗi" log from the measured values against the drawing tolerance,
 * replacing the inspector-typed table that used to be parsed off the sheet (rows 8–14): that table is
 * hand-filled and routinely disagrees with the readings printed beneath it. The sheet table is still
 * ingested into {@code iqc_defects} for later reconciliation — it is simply no longer what the Log tab
 * publishes.
 *
 * <p>One row per (vị trí, mã lỗi) — a position that runs both over and under is two distinct problems.
 * Codes come from {@link SpecVerdictEvaluator#defectCode}: 201/202 = NG dưới/trên giới hạn,
 * 211/212 = sát giới hạn dưới/trên (△). Positions with no numeric window (ngoại quan / ATTRIBUTE)
 * produce no row rather than a fabricated pass (Rule 12).
 *
 * <p>Pure; no Spring, no DB.
 */
public final class DefectLogBuilder {

    /** Values listed in "Hiện Tượng" before the list is elided; {@code count} still reports the total. */
    static final int MAX_LISTED_VALUES = 10;

    private DefectLogBuilder() {}

    /**
     * @param blocks the lot's dimension blocks, already in matrix order (page, then column) — the row
     *               order of the log mirrors it so a reader can walk log → matrix top-to-bottom.
     */
    public static List<DefectDto> build(List<DimensionBlockDto> blocks) {
        List<DefectDto> rows = new ArrayList<>();
        for (DimensionBlockDto b : blocks) {
            // TreeMap → 201, 202, 211, 212 in a stable, meaningful order within one position.
            Map<Integer, List<CavitySampleDto>> byCode = new TreeMap<>();
            for (CavitySampleDto s : b.cavities()) {
                // A min/max pair cell ("28.95/29.09") is one point measured twice and can breach on both
                // ends at once, so a sample may land under more than one code.
                for (Integer code : SpecVerdictEvaluator.defectCodes(
                        s.value(), s.valueText(), b.toleranceMin(), b.toleranceMax())) {
                    byCode.computeIfAbsent(code, k -> new ArrayList<>()).add(s);
                }
            }
            for (Map.Entry<Integer, List<CavitySampleDto>> e : byCode.entrySet()) {
                List<CavitySampleDto> hits = e.getValue();
                rows.add(new DefectDto(
                    rows.size(),
                    b.dimensionCode(),
                    specRaw(b),
                    phenomenon(e.getKey(), hits),
                    e.getKey(),
                    scope(hits),
                    hits.size(),
                    b.page()));
            }
        }
        return List.copyOf(rows);
    }

    /** "29 ±0.1" — the drawing callout verbatim plus the human tolerance notation, as printed. */
    private static String specRaw(DimensionBlockDto b) {
        String nominal = blankToNull(b.nominalRaw());
        String tolerance = blankToNull(b.toleranceRaw());
        if (nominal == null) return tolerance;
        if (tolerance == null) return nominal;
        return nominal + " " + tolerance;
    }

    private static String phenomenon(int code, List<CavitySampleDto> hits) {
        List<String> values = hits.stream().map(DefectLogBuilder::display).toList();
        String listed = values.stream().limit(MAX_LISTED_VALUES).collect(Collectors.joining("; "));
        if (values.size() > MAX_LISTED_VALUES) listed += " …";
        return label(code) + " " + listed;
    }

    private static String label(int code) {
        return switch (code) {
            case SpecVerdictEvaluator.CODE_NG_MIN   -> "ACTUAL UNDER MIN";
            case SpecVerdictEvaluator.CODE_NG_MAX   -> "ACTUAL OVER MAX";
            case SpecVerdictEvaluator.CODE_WARN_MIN -> "ACTUAL CLOSE TO MIN";
            default                                 -> "ACTUAL CLOSE TO MAX";
        };
    }

    /**
     * "Phạm vi": the cavities that breached, or — in LOTNO mode, where every sample sits on cavity 0 —
     * the lot labels. Deduped, first-seen order (samples arrive sorted by cavity/seq).
     */
    private static String scope(List<CavitySampleDto> hits) {
        Set<String> lots = hits.stream().map(CavitySampleDto::lotNo)
            .filter(l -> l != null && !l.isBlank())
            .collect(Collectors.toCollection(LinkedHashSet::new));
        if (!lots.isEmpty()) return String.join(", ", lots);

        Set<String> cavities = hits.stream().map(s -> String.valueOf(s.cavityNo()))
            .collect(Collectors.toCollection(LinkedHashSet::new));
        return "CAV " + String.join(", ", cavities);
    }

    /** What the inspector sees on the sheet: the reading, or a min/max pair cell verbatim. */
    private static String display(CavitySampleDto s) {
        return s.value() != null ? plain(s.value()) : s.valueText();
    }

    /** Plain notation without trailing zeros: DB scale padding ("28.9100") must not leak into the log. */
    private static String plain(BigDecimal v) {
        return v.stripTrailingZeros().toPlainString();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}

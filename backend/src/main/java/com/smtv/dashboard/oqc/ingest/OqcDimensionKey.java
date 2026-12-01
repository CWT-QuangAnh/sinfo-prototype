package com.smtv.dashboard.oqc.ingest;

import java.math.BigDecimal;

/**
 * The OQC dimension identity: {@code group#name}, stored verbatim as {@code
 * drawing_dimensions.dimension_code}.
 *
 * <p>An OQC sheet repeats an item name across groups — "Vị trí" is the D-cut position (10.6±0.2)
 * under "Phần cắt D" and the anti-rotation position (22.34+0.3/-0.2) under "Chống xoay". They are
 * different physical features with different specs, so the name alone cannot identify a dimension:
 * keyed by name, the second row reuses the first's master row, SPC pools both into one chart, and
 * the samples are judged against the wrong tolerance.
 *
 * <p>The group is folded into {@code dimension_code} rather than added as a {@code
 * drawing_dimensions} column because that table is master data shared with IQC: a column would drag
 * in the {@code uk_drawing_dimensions (component_id, dimension_code, version)} unique key (which a
 * nullable group cannot extend without Postgres' NULL-distinct rule silently disabling dedup for
 * ungrouped rows) and would break {@link com.smtv.dashboard.iqc.ingest.IqcUpserter}'s
 * index-by-code assumption. Two qualified codes are simply two distinct codes — every existing
 * constraint and IQC query holds unchanged.
 *
 * <p>An UNGROUPED item keeps its bare name as the code. Only a grouped item is qualified, so this
 * change is confined to the rows that actually collide: ungrouped items keep matching the master
 * rows they already resolve to today (pre-seeded specs, any row IQC
 * provisioned for a shared component), and re-ingest does not duplicate them.
 *
 * <p>{@code '#'} mirrors the separator {@link OqcMeasurementParser} already uses for its
 * {@code groupName#name#subIndex} row identities; group labels and item names in this workbook
 * family carry no {@code '#'} of their own.
 */
public final class OqcDimensionKey {

    private static final String SEP = "#";
    private static final String NOMINAL_SEP = "@";

    private OqcDimensionKey() {}

    /** The stored dimension_code for an item: {@code group#name}, or the bare name when ungrouped. */
    public static String of(String groupName, String itemName) {
        if (itemName == null) return null;
        if (groupName == null || groupName.isBlank()) return itemName;
        return groupName + SEP + itemName;
    }

    /**
     * The stored dimension_code for an item that must additionally be told apart by its nominal:
     * {@code group#name@nominal}.
     *
     * <p>The group is not always enough. "Khớp nối" on D20A13097012A lists "Đường kính ngoài" TWICE —
     * Φ34.4±0.2 and Φ19±0.1 — two different physical features inside ONE group. Keyed by {@link #of},
     * both rows resolved to a single master row, so SPC pooled 740 samples into a bimodal chart and
     * judged the Φ19 readings against the Φ34.4 band.
     *
     * <p>The nominal (not the row's position, its col-A "No.", nor an occurrence counter) is what
     * identifies the feature, because it is a property of the ROW ALONE: a later file that reorders
     * the two rows, or that measures only one of them, still resolves each row to the same master row.
     * A tolerance-only drawing revision (±0.2 → ±0.15) keeps the nominal, and so keeps the SPC history.
     *
     * <p>{@code '@'} separates the nominal rather than a second {@code '#'} so the group/name split
     * stays unambiguous: an UNGROUPED repeated name would otherwise store {@code "name#34.4"}, which
     * {@link #group} could not distinguish from a genuine {@code group#name}.
     */
    public static String withNominal(String groupName, String itemName, BigDecimal nominal) {
        String base = of(groupName, itemName);
        if (base == null || nominal == null) return base;
        return base + NOMINAL_SEP + nominal.stripTrailingZeros().toPlainString();
    }

    /** The code without its nominal qualifier — the lookup key for every sibling of a (group, name),
     *  including legacy rows stored before the qualifier existed. */
    public static String base(String dimensionCode) {
        if (dimensionCode == null) return null;
        int i = dimensionCode.indexOf(NOMINAL_SEP);
        return i < 0 ? dimensionCode : dimensionCode.substring(0, i);
    }

    /** The nominal qualifier of a stored code; {@code null} when the code carries none. */
    public static String nominal(String dimensionCode) {
        if (dimensionCode == null) return null;
        int i = dimensionCode.indexOf(NOMINAL_SEP);
        return i < 0 ? null : dimensionCode.substring(i + 1);
    }

    /** The group label of a stored code; {@code null} when ungrouped or unqualified (legacy rows). */
    public static String group(String dimensionCode) {
        String b = base(dimensionCode);
        if (b == null) return null;
        int i = b.indexOf(SEP);
        if (i <= 0) return null;
        return b.substring(0, i);
    }

    /** The bare item name of a stored code; unqualified (legacy) codes are returned as-is. */
    public static String name(String dimensionCode) {
        String b = base(dimensionCode);
        if (b == null) return null;
        int i = b.indexOf(SEP);
        if (i < 0) return b;
        return b.substring(i + 1);
    }

    /** Display label: {@code "Phần cắt D · Vị trí"}, the bare name when ungrouped, and
     *  {@code "Khớp nối · Đường kính ngoài (34.4)"} when the nominal is part of the identity. */
    public static String label(String dimensionCode) {
        String g = group(dimensionCode);
        String n = name(dimensionCode);
        String base = g == null ? n : g + " · " + n;
        String nom = nominal(dimensionCode);
        return nom == null ? base : base + " (" + nom + ")";
    }
}

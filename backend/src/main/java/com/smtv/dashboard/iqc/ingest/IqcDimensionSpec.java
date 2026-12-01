package com.smtv.dashboard.iqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.ToleranceParser;
import com.smtv.dashboard.iqc.ingest.model.ParsedDimension;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;

import java.math.BigDecimal;
import java.util.Optional;

/** How one sheet position's cells become a tolerance window and a master spec — shared by ingest
 *  auto-provisioning and the manual "sync master from file" action so the two can never disagree. */
public final class IqcDimensionSpec {
    private IqcDimensionSpec() {}

    /** The tolerance window this file's own cells spell out: "nominal + tolerance" ("0.09" / "±0.003"),
     *  or — when "Kích thước" holds the limits themselves ("0.097~0.113", no nominal) — that range. */
    public static Optional<ToleranceParser.Window> fileWindow(ParsedDimension d) {
        return d.nominal() != null
            ? ToleranceParser.parse(d.toleranceRaw(), d.nominal())
            : ToleranceParser.parseRange(d.nominalRaw());
    }

    /** Overwrite {@code dd}'s spec with what the file says (used by sync; never by plain ingest of an
     *  already-specced row). */
    public static void applyFromFile(DrawingDimension dd, ParsedDimension d) {
        dd.setNominalRaw(d.nominalRaw());
        Optional<ToleranceParser.Window> win = fileWindow(d);
        if (win.isPresent()) {
            applySpec(dd, specNominal(d), win.get());
        } else {
            dd.setDimensionType("ATTRIBUTE"); // visual/text position — no numeric SPC window
            dd.setNominal(null);
            dd.setToleranceMin(null);
            dd.setToleranceMax(null);
        }
    }

    /** For a "MAX" one-sided spec the cell value is the UPPER limit, not a target — the design target
     *  is 0 (the deviation ideal). Every other form keeps the cell value as its nominal. */
    static BigDecimal specNominal(ParsedDimension d) {
        boolean isMax = d.toleranceRaw() != null && d.toleranceRaw().trim().equalsIgnoreCase("MAX");
        return isMax ? BigDecimal.ZERO : d.nominal();
    }

    /**
     * Mark a dimension SPC-capable from a parsed tolerance window. The basic/nominal size is stored only
     * when it falls inside the window: a negative-allowance callout ("8.568 -0.03/-0.15" → window
     * [8.418, 8.538]) leaves nominal ABOVE the window, which the {@code ck_drawing_tolerance} CHECK
     * forbids, so it is left null there. SPC (Cp/Cpk, histogram) needs only the window; {@code nominal_raw}
     * preserves the drawing value verbatim either way.
     */
    public static void applySpec(DrawingDimension dd, BigDecimal nominal,
                                 ToleranceParser.Window win) {
        dd.setDimensionType("AUTO");
        dd.setToleranceMin(win.min());
        dd.setToleranceMax(win.max());
        boolean nominalInWindow = nominal != null
            && nominal.compareTo(win.min()) >= 0 && nominal.compareTo(win.max()) <= 0;
        dd.setNominal(nominalInWindow ? nominal : null);
    }
}

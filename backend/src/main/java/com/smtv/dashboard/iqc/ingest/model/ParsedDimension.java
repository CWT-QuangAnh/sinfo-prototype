package com.smtv.dashboard.iqc.ingest.model;

import java.math.BigDecimal;

/** A dimension definition read from VN rows 25–29 at one stride column. */
public record ParsedDimension(
    String code,            // row 25 position, e.g. "7"
    int column,             // POI column index of this dimension's value strip
    BigDecimal nominal,     // row 26 parsed to a number (null when the cell is non-numeric)
    String nominalRaw,      // row 26 verbatim "Kích thước" text (e.g. "φ11.06", "Ngoại quan", "2-1.08")
    String toleranceRaw,    // row 27 (e.g. "±0.03")
    String name,            // row 28
    String instrument,      // row 29
    String verdictSymbol,   // row 57 ○/×/△
    int page                // 1-based matrix page = position-set group (main + same-position
                            // continuation sheets share a page; new-position sheets get a new one)
) {
    /** Immutable copy with the page reassigned once the position-set grouping is known. */
    public ParsedDimension withPage(int p) {
        return new ParsedDimension(code, column, nominal, nominalRaw, toleranceRaw, name, instrument, verdictSymbol, p);
    }
}

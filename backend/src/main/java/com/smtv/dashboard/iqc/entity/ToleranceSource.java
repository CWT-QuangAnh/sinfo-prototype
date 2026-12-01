package com.smtv.dashboard.iqc.entity;

/**
 * Where the tolerance window a lot's dimension was graded against came from (V70).
 *
 * <p>The customer types the tolerance into each measurement workbook, so {@link #FILE} is the normal
 * case and the reason a re-saved file re-grades its own lot. The other two mark rows the reader should
 * not fully trust, and are surfaced rather than hidden (Rule 12).
 */
public enum ToleranceSource {

    /** Parsed from this workbook's own tolerance cell — the lot is judged by its own drawing. */
    FILE,

    /** The file's cell was unreadable; fell back to the component-level {@code drawing_dimensions}. */
    MASTER,

    /** No window anywhere — the verdict is the inspector's hand-typed ○/△/× glyph. */
    NONE
}

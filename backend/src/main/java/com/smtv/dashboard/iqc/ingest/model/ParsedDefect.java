package com.smtv.dashboard.iqc.ingest.model;

/**
 * One row of the embedded "Hiện Tượng / Mã lỗi" defect-summary table (VN sheet rows 8–14, between the
 * header at row 8 and the "LOT NO." block at row 16). This is the inspector-authored authoritative
 * defect log — NOT derived from per-sample isOk (which can disagree with it, e.g. when the sheet's
 * cached verdict formulas are #NAME? broken). Blank cells stay null (Rule 12 — never fabricated).
 */
public record ParsedDefect(
    int ordinal,        // 0-based row order within the table (stable sort key)
    String position,    // col I  (8): Vị Trí Bản Vẽ — drawing position, e.g. "211"
    String specRaw,     // col A  (0): Kích Thước — e.g. "0.66 ±0.05"
    String phenomenon,  // col R  (17): Hiện Tượng — e.g. "ACTUAL CLOSE TO MIN 0.61…" (often blank)
    Integer code,       // col AO (40): Mã lỗi — 201 (sát △) / 202 (vượt ✕)
    String scope,       // col AU (46): Phạm vi — often blank
    Integer count,      // col AY (50): Số vụ
    int sheetPage       // 1-based matrix page this defect's position belongs to (G11 "Trang" column);
                        // derived from the position→page map after dimensions are grouped
) {
    /** Immutable copy with the page resolved from the defect's position once grouping is known. */
    public ParsedDefect withSheetPage(int p) {
        return new ParsedDefect(ordinal, position, specRaw, phenomenon, code, scope, count, p);
    }
}

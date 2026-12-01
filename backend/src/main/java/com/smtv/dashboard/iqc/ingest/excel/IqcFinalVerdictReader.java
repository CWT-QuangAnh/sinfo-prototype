package com.smtv.dashboard.iqc.ingest.excel;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Optional;

/**
 * Reads the inspector's authoritative final judgment — the "Đánh giá cuối cùng" OK/NG form-control
 * checkbox pair on the main 受入检查报告書VN sheet — via {@link WorkbookFormControls}.
 *
 * <p>This is the human verdict that overrides the per-dimension ○/△/× tally: an inspector may pass a
 * lot (OK) despite a △ or accept-special, so the headline phiếu verdict must reflect THIS checkbox,
 * not a computed roll-up (D-IQC-1: trust the sheet, never compute the judgment).
 *
 * <p>The verdict is taken from the OK/NG boxes anchored at the "Đánh giá cuối cùng" label row.
 * ONLY the FIRST OK box and FIRST NG box in that row's band count — the one the inspector actually
 * sees and ticks. Real templates (e.g. NISSEI) stack several duplicate copies of the OK/NG pair on
 * top of each other; a buried copy can carry a STALE {@code checked="Checked"} state left over from
 * the template. Counting "any checked box in the band" let one orphan NG copy flip a lot the
 * inspector passed (OK) to a false NG, so we read the primary pair only and ignore the stacked
 * duplicates.
 *
 * <p>Fail-safe: any parse problem (or a file with no such checkbox) returns {@link Optional#empty()}
 * so ingestion falls back to the computed status rather than crashing.
 */
public final class IqcFinalVerdictReader {

    private static final Logger log = LoggerFactory.getLogger(IqcFinalVerdictReader.class);

    private IqcFinalVerdictReader() {}

    /**
     * @param xlsm          raw workbook bytes
     * @param mainSheetName the main VN sheet name (where the final-verdict checkbox lives)
     * @param labelRow0     0-based row index of the "Đánh giá cuối cùng" label cell; checkboxes
     *                      anchor at this row or the row below it
     * @return "OK" / "NG", or empty when the checkbox is absent or unreadable
     */
    public static Optional<String> read(byte[] xlsm, String mainSheetName, int labelRow0) {
        if (xlsm == null || mainSheetName == null || labelRow0 < 0) return Optional.empty();
        try {
            // Primary pair only: record the checked state of the FIRST OK box and FIRST NG box in the
            // band; later stacked duplicate copies (possibly carrying stale checked states) are ignored.
            Boolean okChecked = null;
            Boolean ngChecked = null;
            for (WorkbookFormControls.Checkbox cb : WorkbookFormControls.read(xlsm, mainSheetName)) {
                int row = cb.anchorRow();
                if (row != labelRow0 && row != labelRow0 + 1) continue; // not the final-verdict band
                String label = cb.label();
                if (label.equals("OK")) { if (okChecked == null) okChecked = cb.checked(); }
                else if (label.equals("NG")) { if (ngChecked == null) ngChecked = cb.checked(); }
            }
            return resolve(Boolean.TRUE.equals(okChecked), Boolean.TRUE.equals(ngChecked));
        } catch (Exception e) {
            log.warn("IQC: could not read final-verdict checkbox (sheet={}, labelRow0={}) — falling back to computed status",
                mainSheetName, labelRow0, e);
            return Optional.empty();
        }
    }

    /** NG dominates (a checked NG is a fail regardless of OK); otherwise a checked OK is a pass. */
    static Optional<String> resolve(boolean okChecked, boolean ngChecked) {
        if (ngChecked) return Optional.of("NG");
        if (okChecked) return Optional.of("OK");
        return Optional.empty();
    }
}

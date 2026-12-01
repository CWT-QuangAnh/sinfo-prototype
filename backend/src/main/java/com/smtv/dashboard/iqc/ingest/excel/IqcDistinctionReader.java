package com.smtv.dashboard.iqc.ingest.excel;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Reads the "Phân biệt" inspection-severity classification — the row-5 form-control checkbox group
 * (Bình thường / Thắt chặt / Nới lỏng / Dữ liệu thử nghiệm / Khác) on the main 受入检查报告书VN sheet.
 *
 * <p>These are legacy Form Controls, which POI does not surface as cell values, so they are read from
 * the workbook's OOXML parts via {@link WorkbookFormControls}. The reader returns the ticked option's
 * Vietnamese label verbatim (the phiếu header shows it as-is, like every other header field), or empty
 * when nothing in the group is ticked.
 *
 * <p>Real templates stack several duplicate copies of the whole group on top of each other, some
 * carrying stale ticks left over from the template (the same hazard that produced false NGs on the
 * final-verdict checkbox). So only each option's FIRST occurrence in document order counts, and the
 * first ticked option among those wins — exactly what the inspector sees ticked on the primary group.
 *
 * <p>Fail-safe: any parse problem (or a file with no such group) returns {@link Optional#empty()} so
 * ingestion records a null classification rather than crashing.
 */
public final class IqcDistinctionReader {

    /** The five Phân biệt options, canonical Vietnamese spelling (whitespace-collapsed). */
    private static final List<String> OPTIONS =
        List.of("Bình thường", "Thắt chặt", "Nới lỏng", "Dữ liệu thử nghiệm", "Khác");

    private IqcDistinctionReader() {}

    /**
     * @param xlsm          raw workbook bytes
     * @param mainSheetName the main VN sheet name (where the Phân biệt group lives)
     * @param labelRow0     0-based row index of the "Phân biệt" label cell; the checkboxes anchor at
     *                      that row or the row just above/below it
     * @return the ticked option's Vietnamese label, or empty when none is ticked / unreadable
     */
    public static Optional<String> read(byte[] xlsm, String mainSheetName, int labelRow0) {
        if (labelRow0 < 0) return Optional.empty();

        // First occurrence of each option wins; later stacked duplicates (possibly stale) are ignored.
        Map<String, Boolean> firstState = new LinkedHashMap<>();
        for (WorkbookFormControls.Checkbox cb : WorkbookFormControls.read(xlsm, mainSheetName)) {
            if (cb.anchorRow() < labelRow0 - 1 || cb.anchorRow() > labelRow0 + 1) continue; // not the Phân biệt band
            String option = canonical(cb.label());
            if (option != null) firstState.putIfAbsent(option, cb.checked());
        }
        return firstState.entrySet().stream()
            .filter(Map.Entry::getValue)
            .map(Map.Entry::getKey)
            .findFirst();
    }

    /** Matches a checkbox label against the known options, returning the canonical spelling or null. */
    private static String canonical(String label) {
        if (label == null) return null;
        for (String option : OPTIONS) {
            if (option.equalsIgnoreCase(label)) return option;
        }
        return null;
    }
}

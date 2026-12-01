package com.smtv.dashboard.iqc.ingest.excel;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DateUtil;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Null-safe, formula-tolerant cell readers. Never throws on a missing/typed cell. */
public final class PoiCells {
    private PoiCells() {}

    /** Trimmed string of any cell type; {@code null} for a blank/missing cell. */
    public static String string(Cell c) {
        if (c == null) return null;
        return switch (c.getCellType()) {
            case STRING -> blankToNull(c.getStringCellValue().trim());
            case NUMERIC -> trimNumber(c.getNumericCellValue());
            case BOOLEAN -> String.valueOf(c.getBooleanCellValue());
            case FORMULA -> formulaString(c);
            default -> null;
        };
    }

    /** Numeric value as BigDecimal; {@code null} if the cell is not a plain number
     *  (text, range like "0.46/0.48", #NAME? formula error, or blank). */
    public static BigDecimal numeric(Cell c) {
        if (c == null) return null;
        try {
            if (c.getCellType() == CellType.NUMERIC) return BigDecimal.valueOf(c.getNumericCellValue());
            if (c.getCellType() == CellType.FORMULA && c.getCachedFormulaResultType() == CellType.NUMERIC) {
                return BigDecimal.valueOf(c.getNumericCellValue());
            }
        } catch (RuntimeException ignore) { /* error cells, etc. */ }
        return null;
    }

    /**
     * Like {@link #numeric(Cell)}, but for measurement-grid sample cells: a FORMULA whose cached
     * result is exactly 0 reads as {@code null} (no measurement) instead of 0.
     *
     * <p>The continuation sheets of the real inspection workbooks fill every sample position with
     * {@code IFERROR(IF(VLOOKUP(...)=0,"",VLOOKUP(...)))} — by the workbook's own convention a
     * lookup of 0 means "nothing recorded here". The unfilled positions nonetheless save a cached
     * numeric 0, so reading them as measurements plants a 0.000000 sample under specs such as
     * 6.8~7.1. A hand-typed 0 is left alone: a MAX callout is stored as the window [0, nominal],
     * where 0 is a perfect part rather than a missing one.
     */
    public static BigDecimal sampleNumeric(Cell c) {
        return isSuppressedFormulaZero(c) ? null : numeric(c);
    }

    /**
     * Text counterpart of {@link #sampleNumeric(Cell)}. Callers read a sample cell as a number
     * first and fall back to text; without this guard a formula cached as 0 would be suppressed by
     * {@code sampleNumeric} only to reappear as the text sample "0".
     */
    public static String sampleText(Cell c) {
        if (isSuppressedFormulaZero(c)) return null;
        return string(c);
    }

    /** A sample position the workbook's own formula treats as empty — see {@link #sampleNumeric}. */
    private static boolean isSuppressedFormulaZero(Cell c) {
        if (c == null || c.getCellType() != CellType.FORMULA) return false;
        BigDecimal v = numeric(c);
        return v != null && v.signum() == 0;
    }

    /** Excel-serial (date-formatted numeric) cell → LocalDate; {@code null} otherwise — including a
     *  text-format date cell. Handles a FORMULA whose cached result is a date-formatted number
     *  (real "lịch hàng về" workbooks derive "Ngày yêu cầu nhận kết quả đo" via {@code =K+4}), the same
     *  way {@link #numeric(Cell)} does. The IQC schedule parser treats a null here as "no received date"
     *  and skips the row (counted as skipped, not an error); the measurement parser reads H7 as text. */
    public static LocalDate date(Cell c) {
        if (c == null) return null;
        CellType type = c.getCellType() == CellType.FORMULA ? c.getCachedFormulaResultType() : c.getCellType();
        if (type == CellType.NUMERIC && DateUtil.isCellDateFormatted(c)) {
            return c.getLocalDateTimeCellValue().toLocalDate();
        }
        return null;
    }

    private static String formulaString(Cell c) {
        try {
            return switch (c.getCachedFormulaResultType()) {
                case STRING -> blankToNull(c.getStringCellValue().trim());
                case NUMERIC -> trimNumber(c.getNumericCellValue());
                default -> null;
            };
        } catch (RuntimeException e) { return null; }
    }

    private static String trimNumber(double d) {
        if (d == Math.rint(d) && !Double.isInfinite(d)) return String.valueOf((long) d);
        return BigDecimal.valueOf(d).stripTrailingZeros().toPlainString();
    }

    private static String blankToNull(String s) { return (s == null || s.isEmpty()) ? null : s; }
}

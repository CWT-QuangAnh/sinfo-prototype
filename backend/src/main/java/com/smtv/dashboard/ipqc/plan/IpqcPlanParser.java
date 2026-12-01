package com.smtv.dashboard.ipqc.plan;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Pure Apache POI parser for the monthly machine-plan workbook
 * ("Kế hoạch kiểm tra công đoạn trước 2026.xlsx").
 *
 * <p>Sheet layout: 5 monthly sheets T1.2026 … T5.2026. Header row is row 4 (0-based idx 3).
 * Columns vary per sheet — all resolution is by header text, never by fixed column letters.
 *
 * <p>Architecture: {@link #parseSheet} does per-sheet work and throws {@link IllegalStateException}
 * on validation failure. {@link #parse} iterates every matching sheet, catches failures, logs a
 * warning, and skips the bad sheet — so the latest month is always returned if it parses cleanly.
 */
@Component
public class IpqcPlanParser {

    private static final Logger log = LoggerFactory.getLogger(IpqcPlanParser.class);

    /**
     * Monthly-sheet name pattern. Real workbooks name these inconsistently — "T5.2026", but also
     * "THÁNG 1.2026", "2.2026" (no prefix) and "t6.2026" (lower-case). Accept an optional,
     * case-insensitive "tháng"/"t" prefix before the month number so no month is silently dropped.
     * Group 1 = month, group 2 = year.
     */
    private static final Pattern SHEET_NAME_RE =
        Pattern.compile("(?iu)^\\s*(?:tháng|t)?\\s*(\\d{1,2})\\.(\\d{4})\\s*$");

    /** Header row index (0-based): Excel row 4. */
    private static final int HEADER_ROW = 3;

    /**
     * Machine keyword → canonical name map (in declaration order; order matters for "last named
     * machine" determination — must match the left-to-right order in the spreadsheet).
     * Normalization: NFC, trim, lowercase, then substring-match.
     */
    private static final Map<String, String> MACHINE_KEYWORDS = new LinkedHashMap<>();

    static {
        MACHINE_KEYWORDS.put("máy jam",    "JAM");
        MACHINE_KEYWORDS.put("quấn dây",   "COIL");
        MACHINE_KEYWORDS.put("lắp ráp",    "ASSY");
        // "khò" not "khò dây": T7.2026 shortens the label to "máy khò"; "khò" is still a
        // substring unique to the weld machine among every header on these sheets.
        MACHINE_KEYWORDS.put("khò",        "WELD");
        MACHINE_KEYWORDS.put("mài",        "GRIND");
        MACHINE_KEYWORDS.put("băng dính",  "TAPE");
    }

    // -------------------------------------------------------------------------
    // Public API
    // -------------------------------------------------------------------------

    /**
     * Parses all matching sheets and returns the aggregated rows.
     * Sheets that throw {@link IllegalStateException} are skipped with a warning.
     */
    public List<MachinePlanRow> parse(Workbook workbook) {
        List<MachinePlanRow> result = new ArrayList<>();
        int parsed = 0;
        int skipped = 0;
        for (int i = 0; i < workbook.getNumberOfSheets(); i++) {
            Sheet sheet = workbook.getSheetAt(i);
            String name = sheet.getSheetName();
            if (!SHEET_NAME_RE.matcher(name).matches()) continue;
            try {
                List<MachinePlanRow> rows = parseSheet(sheet);
                result.addAll(rows);
                parsed++;
                log.debug("ipqc-plan: parsed sheet '{}' → {} rows", name, rows.size());
            } catch (IllegalStateException e) {
                skipped++;
                log.warn("ipqc-plan: skipping sheet '{}' — {}", name, e.getMessage());
            }
        }
        log.info("ipqc-plan: {} sheet(s) parsed, {} skipped", parsed, skipped);
        return result;
    }

    /**
     * Parses a single sheet. Package-visible so the test can target it directly.
     *
     * @throws IllegalStateException if validation fails or required structure can't be resolved
     */
    List<MachinePlanRow> parseSheet(Sheet sheet) {
        String sheetName = sheet.getSheetName();
        String planMonth = planMonthFromName(sheetName);

        Row headerRow = sheet.getRow(HEADER_ROW);
        if (headerRow == null) {
            throw new IllegalStateException(
                "ipqc-plan: sheet '" + sheetName + "' has no row at index " + HEADER_ROW);
        }

        // --- Resolve named-machine columns ---
        // Machine labels usually sit on the header row, but T7.2026 puts them on a merged band one
        // row above (leaving only "Ngày"/băng-dính/PIN on the header row). Search both rows per column.
        Row bandRow = sheet.getRow(HEADER_ROW - 1);
        Map<String, Integer> machineColumns = resolveMachineColumns(headerRow, bandRow);

        // --- Resolve Tổng column ---
        int tongCol = findColEquals(headerRow, "tổng");
        if (tongCol < 0) {
            throw new IllegalStateException(
                "ipqc-plan: sheet '" + sheetName + "' has no 'Tổng' header column");
        }

        // --- Resolve PIN columns (between last named-machine col and Tổng col) ---
        int lastMachineCol = machineColumns.values().stream().mapToInt(v -> v).max().orElse(-1);
        List<Integer> pinCols = new ArrayList<>();
        if (lastMachineCol >= 0) {
            for (int c = lastMachineCol + 1; c < tongCol; c++) {
                pinCols.add(c);
            }
        }

        // --- Resolve key rows ---
        int keHoachRow = findRowWithColA(sheet, "kế hoạch");
        if (keHoachRow < 0) {
            throw new IllegalStateException(
                "ipqc-plan: sheet '" + sheetName + "' has no 'Kế hoạch' row");
        }

        int actualRow = findRowWithColA(sheet, "tổng");
        if (actualRow < 0) {
            // Fallback: find nearest row above Kế hoạch that has numeric values in named-machine cols
            actualRow = findActualRowFallback(sheet, keHoachRow, machineColumns);
        }
        if (actualRow < 0) {
            throw new IllegalStateException(
                "ipqc-plan: sheet '" + sheetName + "' — cannot resolve actual-totals row");
        }

        Row planRow      = sheet.getRow(keHoachRow);
        Row actualRowObj = sheet.getRow(actualRow);

        List<MachinePlanRow> rows = extractRows(planMonth, planRow, actualRowObj, machineColumns, pinCols);
        reconcileSums(sheetName, rows, planRow, actualRowObj, tongCol);
        return rows;
    }

    /**
     * Resolves each named-machine canonical name → header column index (machines absent on a sheet
     * are omitted). A label matches whether it sits on {@code headerRow} or the {@code bandRow} above.
     */
    private static Map<String, Integer> resolveMachineColumns(Row headerRow, Row bandRow) {
        Map<String, Integer> machineColumns = new LinkedHashMap<>();
        for (Map.Entry<String, String> entry : MACHINE_KEYWORDS.entrySet()) {
            int col = findColContaining(headerRow, bandRow, entry.getKey());
            if (col >= 0) {
                machineColumns.put(entry.getValue(), col);
            }
        }
        return machineColumns;
    }

    /** Builds the per-machine rows (incl GRIND/TAPE, possibly 0) plus the aggregated PIN row. */
    private static List<MachinePlanRow> extractRows(String planMonth, Row planRow, Row actualRowObj,
                                                    Map<String, Integer> machineColumns, List<Integer> pinCols) {
        List<MachinePlanRow> rows = new ArrayList<>();
        for (String machineName : MACHINE_KEYWORDS.values()) {
            Integer col = machineColumns.get(machineName);
            int planned = col != null ? intCellValue(planRow,      col) : 0;
            int actual  = col != null ? intCellValue(actualRowObj, col) : 0;
            rows.add(new MachinePlanRow(planMonth, machineName, planned, actual));
        }
        // PIN has one sub-column per model and the model set grows month to month. BOTH plan and
        // actual are summed across every sub-column: some months keep the whole PIN plan in one
        // merged cell (others stay 0), others spread it per-model (e.g. T2=42/27/42, T3=69/69/2/45).
        // Summing handles both — taking only the first column dropped the extra models from the plan.
        int pinActual = 0;
        int pinPlanned = 0;
        for (int c : pinCols) {
            pinActual  += intCellValue(actualRowObj, c);
            pinPlanned += intCellValue(planRow,      c);
        }
        rows.add(new MachinePlanRow(planMonth, "PIN", pinPlanned, pinActual));
        return rows;
    }

    /**
     * Logs a warning if the per-machine sums disagree with the sheet's own Tổng-column totals.
     * Does NOT drop the month: the wall only needs each machine's plan + actual, and real workbooks
     * carry the odd arithmetic slip in the summary cell. The mismatch is surfaced (not silently
     * swallowed) so a maintainer can chase a bad workbook, but the month is still ingested.
     */
    private static void reconcileSums(String sheetName, List<MachinePlanRow> rows,
                                      Row planRow, Row actualRowObj, int tongCol) {
        int tongActualCell  = intCellValue(actualRowObj, tongCol);
        int tongPlannedCell = intCellValue(planRow,      tongCol);
        int sumActual  = rows.stream().mapToInt(MachinePlanRow::actualCount).sum();
        int sumPlanned = rows.stream().mapToInt(MachinePlanRow::plannedCount).sum();

        if (tongActualCell != 0 && sumActual != tongActualCell) {
            log.warn("ipqc-plan: sheet '{}' actual Σ={} != Tổng cell={} — ingesting per-machine values anyway",
                sheetName, sumActual, tongActualCell);
        }
        if (tongPlannedCell != 0 && sumPlanned != tongPlannedCell) {
            log.warn("ipqc-plan: sheet '{}' planned Σ={} != Tổng cell={} — ingesting per-machine values anyway",
                sheetName, sumPlanned, tongPlannedCell);
        }
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------

    /** Derives "yyyy-MM" from sheet name like "T5.2026". */
    private static String planMonthFromName(String name) {
        Matcher m = SHEET_NAME_RE.matcher(name);
        if (!m.matches()) {
            throw new IllegalStateException("ipqc-plan: sheet name '" + name + "' doesn't match T\\d+.\\d{4}");
        }
        int month = Integer.parseInt(m.group(1));
        int year  = Integer.parseInt(m.group(2));
        return String.format("%d-%02d", year, month);
    }

    /**
     * Finds the first column whose normalized text CONTAINS the needle, checking the header row and
     * the band row above it (a machine label may sit on either). Returns -1 if not found.
     */
    private static int findColContaining(Row header, Row band, String needle) {
        String n = normalize(needle);
        int cols = Math.max(
            header != null ? header.getLastCellNum() : 0,
            band   != null ? band.getLastCellNum()   : 0);
        for (int c = 0; c < cols; c++) {
            if (cellContains(header, c, n) || cellContains(band, c, n)) return c;
        }
        return -1;
    }

    /** True if {@code row}'s cell {@code c} normalizes to text containing {@code normalizedNeedle}. */
    private static boolean cellContains(Row row, int c, String normalizedNeedle) {
        if (row == null) return false;
        String v = PoiCells.string(row.getCell(c));
        return v != null && normalize(v).contains(normalizedNeedle);
    }

    /**
     * Finds a column in the header row whose normalized text EQUALS the needle exactly.
     * Returns -1 if not found.
     */
    private static int findColEquals(Row header, String needle) {
        String n = normalize(needle);
        for (int c = 0; c < header.getLastCellNum(); c++) {
            String v = PoiCells.string(header.getCell(c));
            if (v != null && normalize(v).equals(n)) return c;
        }
        return -1;
    }

    /**
     * Finds the first row (0-based) in col A whose normalized text equals {@code needle}.
     * Returns -1 if not found.
     */
    private static int findRowWithColA(Sheet sheet, String needle) {
        String n = normalize(needle);
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String v = PoiCells.string(row.getCell(0));
            if (v != null && normalize(v).equals(n)) return r;
        }
        return -1;
    }

    /**
     * Fallback for sheets (T1/T3) that have a blank col-A on the actual-totals row.
     * Scans upward from {@code keHoachRow} to find the nearest row that has numeric
     * values in at least one of the named-machine columns.
     */
    private static int findActualRowFallback(Sheet sheet, int keHoachRow,
                                              Map<String, Integer> machineColumns) {
        if (machineColumns.isEmpty()) return -1;
        for (int r = keHoachRow - 1; r >= 0; r--) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            boolean hasNumeric = machineColumns.values().stream()
                .anyMatch(col -> PoiCells.numeric(row.getCell(col)) != null);
            if (hasNumeric) return r;
        }
        return -1;
    }

    /** Reads a cell as an int; returns 0 for blank/non-numeric cells. */
    private static int intCellValue(Row row, int col) {
        if (row == null) return 0;
        Cell c = row.getCell(col);
        BigDecimal v = PoiCells.numeric(c);
        return v != null ? v.intValue() : 0;
    }

    /**
     * Unicode NFC normalization + trim + lowercase.
     * Matches the spec: normalize, then substring/equality comparisons.
     */
    private static String normalize(String s) {
        if (s == null) return "";
        s = Normalizer.normalize(s, Normalizer.Form.NFC);
        return s.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }
}

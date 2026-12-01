package com.smtv.dashboard.iqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import com.smtv.dashboard.iqc.ingest.model.ParsedArrivalRow;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;
import java.util.regex.Pattern;

/**
 * Parses the "Lịch hàng về" arrival schedule. Selects the month sheet (name like {@code 05.2026});
 * the header row is detected by scanning for known anchor labels (falls back to Excel row 7).
 * {@code source_month} is derived from the sheet name. If a valid "MẪU" sample sheet is also
 * present, its rows are merged in under the same source month with an offset STT.
 * Arrival files whose derived month is before {@code smtv.iqc.arrival.min-month} (when set) are
 * skipped (empty parse); a blank value ingests all months.
 */
@Component
public class IqcArrivalParser {

    private static final Logger log = LoggerFactory.getLogger(IqcArrivalParser.class);

    private static final Pattern MONTH_SHEET = Pattern.compile("^T?\\d{1,2}\\.\\d{4}$");
    private static final int HEADER_SCAN_LIMIT = 12;  // Excel rows 1–13 scanned for the header
    private static final int FALLBACK_HEADER_ROW = 6;   // Excel row 7 (0-based) — data-sheet default
    private static final String SAMPLE_SHEET_NAME = "MẪU";
    private static final int SAMPLE_STT_OFFSET = 900_000;  // keeps sample STT clear of real STT (<1000)
    private static final int BLANK_STT_BASE = 800_000;     // synthetic STT for un-numbered data rows

    private final YearMonth minMonth;   // null when not configured — no cutoff

    public IqcArrivalParser(@Value("${smtv.iqc.arrival.min-month:}") String minMonthRaw) {
        this.minMonth = (minMonthRaw == null || minMonthRaw.isBlank())
            ? null
            : YearMonth.parse(minMonthRaw.trim());   // malformed → fail fast at bean creation
    }

    /** Bundles the parsed rows with the month derived from the sheet name. */
    public record ParsedArrivalFile(String sourceMonth, List<ParsedArrivalRow> rows) {}

    public ParsedArrivalFile parse(byte[] xlsx) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet monthSheet = findMonthSheet(wb);
            if (monthSheet == null) {
                log.warn("No month-named sheet (pattern {}) in workbook — skipping file", MONTH_SHEET.pattern());
                return new ParsedArrivalFile(null, List.of());
            }
            String month = toSourceMonth(monthSheet.getSheetName());
            if (minMonth != null && YearMonth.parse(month).isBefore(minMonth)) {
                log.info("Arrival file month {} is before cutoff {} — skipped", month, minMonth);
                return new ParsedArrivalFile(month, List.of());
            }
            List<ParsedArrivalRow> rows = new ArrayList<>(parseSheet(monthSheet, 0));

            Sheet sampleSheet = findSampleSheet(wb);
            if (sampleSheet != null) {
                if (isValidArrivalSheet(sampleSheet)) {
                    rows.addAll(parseSheet(sampleSheet, SAMPLE_STT_OFFSET));
                } else {
                    log.warn("MẪU sheet present but invalid (missing QC columns) — skipped for {}",
                        month);
                }
            }
            return new ParsedArrivalFile(month, rows);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse IQC arrival schedule", e);
        }
    }

    /** First sheet whose name matches the month pattern (e.g. "06.2026"), or null if none —
     *  the caller then skips the file rather than guessing sheet 0. */
    private Sheet findMonthSheet(Workbook wb) {
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            if (MONTH_SHEET.matcher(wb.getSheetName(i).trim()).matches()) return wb.getSheetAt(i);
        }
        return null;
    }

    /** Sheet whose trimmed name is exactly "MẪU" (case-insensitive), or null. Deliberately exact —
     *  excludes "iqc", "nháp IQC ", "kế hoach mẫu ", "Hàng mẫu". */
    private Sheet findSampleSheet(Workbook wb) {
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            if (wb.getSheetName(i).trim().equalsIgnoreCase(SAMPLE_SHEET_NAME)) return wb.getSheetAt(i);
        }
        return null;
    }

    /** A MẪU sheet is only mergeable if its detected header carries the QC-result columns; otherwise
     *  it is a bare forward-looking list that would add zero-value rows. */
    private boolean isValidArrivalSheet(Sheet sheet) {
        Map<String, Integer> cols = headerIndex(sheet.getRow(findHeaderRow(sheet)));
        return cols.containsKey("stt") && cols.containsKey("quality")
            && cols.containsKey("actualRecv") && cols.containsKey("qc");
    }

    /** "05.2026" -> "2026-05"; "T5.2026" -> "2026-05". */
    static String toSourceMonth(String sheetName) {
        String s = sheetName.trim().replaceFirst("^T", "");
        String[] mp = s.split("\\.");
        return mp[1] + "-" + String.format("%02d", Integer.parseInt(mp[0]));
    }

    /** True when a normalized header label is the row-sequence column. Uses EQUALITY for "no"/"no."
     *  (not a prefix) so it cannot swallow the "NOTE" column. */
    static boolean isSeqHeader(String normalized) {
        return normalized.startsWith("stt") || normalized.equals("no") || normalized.equals("no.");
    }

    /** The first row (Excel 1–13) that has a sequence header ("STT"/"No.") plus another known
     *  anchor. Falls back to row 7 so the proven data-sheet layout is never mis-detected. */
    private int findHeaderRow(Sheet sheet) {
        int last = Math.min(sheet.getLastRowNum(), HEADER_SCAN_LIMIT);
        for (int r = 0; r <= last; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            boolean hasSeq = false, hasAnchor = false;
            for (Cell c : row) {
                String label = PoiCells.string(c);
                if (label == null) continue;
                String l = label.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
                if (isSeqHeader(l)) hasSeq = true;
                else if (l.contains("part name") || l.contains("chất lượng")) hasAnchor = true;
            }
            if (hasSeq && hasAnchor) return r;
        }
        return FALLBACK_HEADER_ROW;
    }

    private List<ParsedArrivalRow> parseSheet(Sheet sheet, int sttOffset) {
        int headerRow = findHeaderRow(sheet);
        Map<String, Integer> cols = headerIndex(sheet.getRow(headerRow));
        List<ParsedArrivalRow> rows = new ArrayList<>();
        for (int r = headerRow + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            ParsedArrivalRow parsed = parseRow(row, cols, sttOffset);
            if (parsed != null) rows.add(parsed);
        }
        return rows;
    }

    /**
     * Maps a logical field key -> column index by matching normalized header labels with 'contains'
     * anchors. There are TWO {@code QTY/Số lượng} headers (plan + actual); they are collected in
     * column order and assigned {@code qtyPlan} (first) and {@code qtyActual} (second).
     */
    private Map<String, Integer> headerIndex(Row header) {
        Map<String, Integer> idx = new HashMap<>();
        TreeSet<Integer> qtyCols = new TreeSet<>();
        if (header == null) return idx;
        for (Cell c : header) {
            String label = PoiCells.string(c);
            if (label == null) continue;
            String l = label.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
            int i = c.getColumnIndex();
            if (l.contains("qty") || l.contains("số lượng")) qtyCols.add(i);
            else if (isSeqHeader(l)) idx.put("stt", i);
            else if (l.contains("ax")) idx.put("ax", i);
            else if (l.contains("order no")) idx.put("order", i);
            else if (l.contains("part name")) idx.put("drawing", i);
            else if (l.contains("end of")) idx.put("rev", i);
            else if (l.contains("description") || l.contains("mô tả")) idx.put("desc", i);
            else if (l.contains("supplier")) idx.put("supplier", i);
            else if (l.contains("issued")) idx.put("issued", i);
            else if (l.contains("delivery")) idx.put("delivery", i);
            else if (l.contains("nhận kế hoạch")) idx.put("planRecv", i);
            else if (l.contains("thực tế nhận")) idx.put("actualRecv", i);
            else if (l.contains("yêu cầu nhận")) idx.put("required", i);
            else if (l.contains("xác nhận qc")) idx.put("qc", i);
            else if (l.contains("chất lượng")) idx.put("quality", i);
            else if (l.contains("mức độ")) idx.put("level", i);
            else if (l.contains("id no")) idx.put("idno", i);
            else if (l.contains("data xuất")) idx.put("export", i);
            else if (l.contains("note")) idx.put("note", i);
        }
        Integer[] qty = qtyCols.toArray(new Integer[0]);
        if (qty.length > 0) idx.put("qtyPlan", qty[0]);
        if (qty.length > 1) idx.put("qtyActual", qty[1]);
        return idx;
    }

    /**
     * A row's STT is normally its sequence number. When column A is blank the row is NOT automatically
     * a footer: the factory inserts lines mid-sheet without renumbering, and those carry real data
     * (July 2026 had 3 such lines in the test fixture, 10 in the live file — every one of them was
     * being dropped). Such a row is kept under a synthetic STT derived from its Excel row index, which
     * keeps the {@code (source_month, stt)} natural key unique and stable across re-polls. Only a row
     * with neither a drawing code nor an ID NO is a genuine blank/spacer row and is still skipped.
     */
    private ParsedArrivalRow parseRow(Row row, Map<String, Integer> cols, int sttOffset) {
        Integer stt = intVal(row, cols, "stt");
        if (stt == null) {
            boolean hasData = str(row, cols, "drawing") != null || str(row, cols, "idno") != null;
            if (!hasData) return null;   // blank/footer row → skip
            stt = BLANK_STT_BASE + row.getRowNum();
        }
        return new ParsedArrivalRow(
            sttOffset + stt,
            str(row, cols, "ax"), str(row, cols, "order"),
            str(row, cols, "drawing"), str(row, cols, "rev"), str(row, cols, "desc"),
            str(row, cols, "supplier"),
            date(row, cols, "issued"), date(row, cols, "delivery"),
            date(row, cols, "planRecv"), date(row, cols, "actualRecv"), date(row, cols, "required"),
            intVal(row, cols, "qtyPlan"), intVal(row, cols, "qtyActual"),
            qcConfirm(row, cols), quality(row, cols), str(row, cols, "level"),
            str(row, cols, "idno"), str(row, cols, "export"), str(row, cols, "note"));
    }

    private static String str(Row row, Map<String, Integer> cols, String key) {
        Cell c = cell(row, cols, key);
        return c == null ? null : PoiCells.string(c);
    }

    private static LocalDate date(Row row, Map<String, Integer> cols, String key) {
        Cell c = cell(row, cols, key);
        return c == null ? null : PoiCells.date(c);
    }

    private static Integer intVal(Row row, Map<String, Integer> cols, String key) {
        Cell c = cell(row, cols, key);
        if (c == null) return null;
        BigDecimal n = PoiCells.numeric(c);
        return n == null ? null : n.intValue();
    }

    /** "Xác nhận QC" can hold a confirmation date (most rows) or free text — keep either as a string. */
    private static String qcConfirm(Row row, Map<String, Integer> cols) {
        Cell c = cell(row, cols, "qc");
        if (c == null) return null;
        LocalDate d = PoiCells.date(c);
        return d != null ? d.toString() : PoiCells.string(c);
    }

    /**
     * "Chất lượng" → "OK" | "NG" | "CHECKING" | null.
     *
     * <p>OK/NG match exactly (case-insensitive) as before. "Đang Ktra" (đang kiểm tra — under
     * inspection, no verdict yet) is matched on the ASCII-folded text so every hand-typed variant
     * lands: "Đang Ktra", "đang KT", "ĐANG KIỂM TRA". Order matters — OK/NG are checked first so a
     * future "OK dang kt" style note can never be read as in-progress.
     *
     * <p>Everything else stays null. That is deliberate, not laziness: a scan of the 2026 workbooks
     * found 'CNDB', 'K VỀ' and a form code living in this column, and a catch-all "not OK/NG means
     * in progress" rule would count those as lots under inspection.
     */
    private static String quality(Row row, Map<String, Integer> cols) {
        String q = str(row, cols, "quality");
        if (q == null) return null;
        String u = q.trim().toUpperCase(Locale.ROOT);
        if (u.equals("OK") || u.equals("NG")) return u;
        return isChecking(foldAscii(q)) ? "CHECKING" : null;
    }

    /** True for the folded spellings of "đang kiểm tra". Two prefixes are needed, not one: the
     *  abbreviated forms fold to "dang kt..." ("Đang Ktra", "đang KT") but the full phrase folds to
     *  "dang kiem tra", which does NOT contain "dang kt". Both are typed on the line, so matching
     *  only the abbreviation would drop the spelled-out rows into the blank bucket. */
    private static boolean isChecking(String folded) {
        return folded.contains("dang kt") || folded.contains("dang kiem tra");
    }

    /** NFD → drop combining marks → đ→d → lowercase → collapse whitespace. Mirrors OqcArrivalParser's
     *  fold(): the two verticals are separate slices and neither owns a shared text utility. */
    private static String foldAscii(String s) {
        String n = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .replace('đ', 'd').replace('Đ', 'D');
        return n.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    private static Cell cell(Row row, Map<String, Integer> cols, String key) {
        Integer i = cols.get(key);
        return i == null ? null : row.getCell(i);
    }
}

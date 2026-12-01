package com.smtv.dashboard.oqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.HeaderAnchor;
import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import com.smtv.dashboard.oqc.ingest.excel.OqcText;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcArrivalRow;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Parses File 1 ("Kế hoạch sản xuất" — production plan): one Line per sheet, one emitted row per
 * plan line that has a {@code Pro.date}. Column positions drift between sheets (CLUTCH keeps
 * Pro.date in col K; ARMATURE/WIRE HARDNESS add a col K and push it to col L), so columns are
 * anchored by header LABEL via {@link HeaderAnchor#columnContaining}, never by fixed coordinate.
 * The header row itself is not fixed (mostly Excel row 4, "CLUTCH Line 1 " row 5) — it is located
 * by scanning the first {@value #HEADER_SCAN_ROWS} rows for the one containing a "Pro.date" cell.
 * Non-line sheets (Note / Sheet1 / Sheet2) are skipped. Text is NFKC-normalized via {@link OqcText}.
 */
@Component
public class OqcArrivalParser {

    private static final Logger log = LoggerFactory.getLogger(OqcArrivalParser.class);

    private static final int HEADER_SCAN_ROWS = 8; // scan Excel rows 1..8 for the header

    /** Sheets that are never production-plan lines (case-insensitive, trimmed). */
    private static final Set<String> SKIP_SHEETS = Set.of("note", "sheet1", "sheet2");

    // Header-label anchors (normalized = lowercased, whitespace-collapsed by HeaderAnchor).
    private static final String A_PRO_DATE   = "pro.date";   // "Pro.date" (required)
    private static final String A_PRO_PLAN   = "plan no";    // "Pro. Plan No."
    private static final String A_DRAWING    = "drawing no"; // "DRAWING No."
    private static final String A_VER        = "ver.";       // "Ver." (dot guards against "delivery")
    private static final String A_MODEL      = "model";      // "Model"
    private static final String A_CUST_PART  = "part number";// "Customer's part number"
    private static final String A_CUST_CODE  = "customer code"; // "Customer code"
    private static final String A_DELIVERY   = "delivery";   // "Delivery date"
    private static final String A_PRO_QTY    = "pro. q";     // "Pro. Q.ty"

    public List<ParsedOqcArrivalRow> parse(byte[] xlsx) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            List<ParsedOqcArrivalRow> out = new ArrayList<>();
            for (int i = 0; i < wb.getNumberOfSheets(); i++) {
                Sheet sheet = wb.getSheetAt(i);
                String name = sheet.getSheetName().trim();
                if (SKIP_SHEETS.contains(name.toLowerCase(Locale.ROOT))) continue;
                parseSheet(sheet, name, out);
            }
            return out;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse OQC production plan (File 1)", e);
        }
    }

    private void parseSheet(Sheet sheet, String lineCode, List<ParsedOqcArrivalRow> out) {
        int headerRowIdx = findHeaderRow(sheet);
        if (headerRowIdx < 0) {
            log.debug("OQC plan: sheet '{}' has no Pro.date header — skipping", lineCode);
            return; // not a line sheet (no Pro.date column anywhere in the scan window)
        }
        Row header = sheet.getRow(headerRowIdx);
        int cProDate  = HeaderAnchor.columnContaining(header, A_PRO_DATE);
        int cProPlan  = HeaderAnchor.columnContaining(header, A_PRO_PLAN);
        int cDrawing  = HeaderAnchor.columnContaining(header, A_DRAWING);
        int cVer      = HeaderAnchor.columnContaining(header, A_VER);
        int cModel    = HeaderAnchor.columnContaining(header, A_MODEL);
        int cCustPart = HeaderAnchor.columnContaining(header, A_CUST_PART);
        int cCustCode = HeaderAnchor.columnContaining(header, A_CUST_CODE);
        int cDelivery = HeaderAnchor.columnContaining(header, A_DELIVERY);
        int cProQty   = HeaderAnchor.columnContaining(header, A_PRO_QTY);
        int cKetQua   = ketQuaColumn(header);

        for (int r = headerRowIdx + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            LocalDate proDate = dateAt(row, cProDate);
            if (proDate == null) continue; // only dated lines are ingested

            String drawingNo = strAt(row, cDrawing);
            // Skip rows missing DRAWING No. — but only when the sheet actually HAS a DRAWING No. column
            // (cDrawing >= 0). A sheet with no such column must not have every row silently dropped
            // ("missing" is only meaningful relative to an existing column).
            if (cDrawing >= 0 && drawingNo == null) continue;

            out.add(new ParsedOqcArrivalRow(
                lineCode,
                strAt(row, cProPlan),
                drawingNo,
                strAt(row, cVer),
                strAt(row, cModel),
                strAt(row, cCustPart),
                strAt(row, cCustCode),
                dateAt(row, cDelivery),
                proDate,
                longAt(row, cProQty),
                ketQuaAt(row, cKetQua)));
        }
    }

    /** First row in the scan window that has a Pro.date header cell, or -1. */
    private static int findHeaderRow(Sheet sheet) {
        int last = Math.min(HEADER_SCAN_ROWS - 1, sheet.getLastRowNum());
        for (int r = 0; r <= last; r++) {
            Row row = sheet.getRow(r);
            if (row != null && HeaderAnchor.columnContaining(row, A_PRO_DATE) >= 0) return r;
        }
        return -1;
    }

    private static String strAt(Row row, int col) {
        if (col < 0) return null;
        return OqcText.normalize(PoiCells.string(row.getCell(col)));
    }

    private static LocalDate dateAt(Row row, int col) {
        if (col < 0) return null;
        return PoiCells.date(row.getCell(col)); // date-formatted numeric cell → LocalDate, else null
    }

    private static Long longAt(Row row, int col) {
        if (col < 0) return null;
        BigDecimal n = PoiCells.numeric(row.getCell(col));
        return n == null ? null : n.longValue();
    }

    /** Column whose header contains "kết quả" — diacritic/case/space-insensitive (the shared
     *  HeaderAnchor folds neither diacritics nor Unicode form, and Vietnamese precomposed vs
     *  decomposed forms differ), or -1 when the plan sheet has no KẾT QUẢ column. */
    private static int ketQuaColumn(Row header) {
        for (int c = 0; c < header.getLastCellNum(); c++) {
            String v = OqcText.normalize(PoiCells.string(header.getCell(c)));
            if (v != null && fold(v).contains("ket qua")) return c;
        }
        return -1;
    }

    /** "KẾT QUẢ" cell → "OK" / "NG" / "CHECKING" / null. NFKC folds full-width ＯＫ/ＮＧ. "Đang Ktra"
     *  (đang kiểm tra — under inspection, no verdict) matches on the diacritic-folded text so hand-typed
     *  variants all land; the check runs AFTER OK/NG so an exact verdict always wins. Anything else —
     *  blank, "△", "-", stray notes — stays null ("chưa có kết quả"), unchanged. */
    private static String ketQuaAt(Row row, int col) {
        if (col < 0) return null;
        String v = OqcText.normalize(PoiCells.string(row.getCell(col)));
        if (v == null) return null;
        return switch (v.toUpperCase(Locale.ROOT)) {
            case "OK" -> "OK";
            case "NG" -> "NG";
            default -> isChecking(fold(v)) ? "CHECKING" : null;
        };
    }

    /** True for the folded spellings of "đang kiểm tra". Two prefixes are needed, not one: the
     *  abbreviated forms fold to "dang kt..." ("Đang Ktra", "đang KT") but the full phrase folds to
     *  "dang kiem tra", which does NOT contain "dang kt". Kept identical to the IQC parser's rule —
     *  the plan tile adds the two verticals' counts side by side, so they must agree on what counts. */
    private static boolean isChecking(String folded) {
        return folded.contains("dang kt") || folded.contains("dang kiem tra");
    }

    /** Lower-case, strip diacritics (NFD, drop combining marks; đ→d), and collapse whitespace
     *  (so a multi-line "KẾT\nQUẢ" header still matches) for label matching. */
    private static String fold(String s) {
        String d = Normalizer.normalize(s, Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "")
            .replace('đ', 'd').replace('Đ', 'D');
        return d.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }
}

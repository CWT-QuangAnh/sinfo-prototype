package com.smtv.dashboard.btcl.ingest;

import com.smtv.dashboard.btcl.ingest.model.ParsedBtclFile;
import com.smtv.dashboard.btcl.ingest.model.ParsedBtclRow;
import com.smtv.dashboard.iqc.ingest.excel.HeaderAnchor;
import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.*;

/** Parses the two stacked tables (BTCL rows, then TTCL rows) of the `BTCL` sheet.
 *  Tolerant: unmapped category → null + warning; unparseable date → null + warning; never throws on row data. */
@Component
public class BtclParser {
    private static final Logger log = LoggerFactory.getLogger(BtclParser.class);

    // NGÀY PHÁT SINH is typed by hand and arrives either day-first (20/01/2026) or year-first
    // (2026/08/05, the form the whole column switched to). STRICT + uuuu so 31/2/2026 is rejected
    // with a warning rather than smart-resolved to a real day. Year-first is unambiguous — a
    // 4-digit leading field can never be a day — so the two patterns cannot cross-match.
    private static final List<DateTimeFormatter> SLASH = List.of(
        DateTimeFormatter.ofPattern("d/M/uuuu").withResolverStyle(ResolverStyle.STRICT),
        DateTimeFormatter.ofPattern("uuuu/M/d").withResolverStyle(ResolverStyle.STRICT));

    private static final Map<String, String> CATEGORY = Map.of(
        "linh kiện", "LINH_KIEN",
        "thiết kế",  "THIET_KE",
        "sản xuất",  "SAN_XUAT");

    public ParsedBtclFile parse(byte[] xlsx) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = sheetContaining(wb, "btcl");
            if (sheet == null) throw new IllegalStateException("No 'BTCL' sheet found");
            List<String> warnings = new ArrayList<>();
            List<ParsedBtclRow> rows = new ArrayList<>();
            List<String> tables = new ArrayList<>(2);
            // Two tables, located by their title anchors in column A.
            int btclTitle = findTitleRow(sheet, "btcl trên line");
            int ttclTitle = findTitleRow(sheet, "ttcl trên line");
            if (btclTitle < 0) throw new IllegalStateException("BTCL title row not found");
            int btclEnd = ttclTitle > btclTitle ? ttclTitle : sheet.getLastRowNum() + 1;
            if (parseTable(sheet, "BTCL", btclTitle + 1, btclEnd, rows, warnings)) tables.add("BTCL");
            if (ttclTitle >= 0
                && parseTable(sheet, "TTCL", ttclTitle + 1, sheet.getLastRowNum() + 1, rows, warnings))
                tables.add("TTCL");
            return new ParsedBtclFile(rows, warnings, tables);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse BTCL workbook", e);
        }
    }

    /** headerRowIdx = title+1; data starts header+1, runs until endExclusive or first all-blank-key row.
     *  Returns false when the header row is missing — the table could not be read, so the caller must
     *  not treat its zero rows as "the factory emptied it". */
    private boolean parseTable(Sheet sheet, String type, int headerRowIdx, int endExclusive,
                               List<ParsedBtclRow> out, List<String> warnings) {
        Row header = sheet.getRow(headerRowIdx);
        if (header == null) { warnings.add(type + ": header row missing"); return false; }
        int cStt      = HeaderAnchor.columnContaining(header, "stt");
        int cPart     = HeaderAnchor.columnContaining(header, "mã linh kiện");
        int cPartName = HeaderAnchor.columnContaining(header, "tên linh kiện");
        int cDefect   = HeaderAnchor.columnContaining(header, "tên lỗi");
        int cSupplier = HeaderAnchor.columnContaining(header, "nhà cung cấp");
        int cCat      = HeaderAnchor.columnContaining(header, "loại lỗi");
        int cDate     = HeaderAnchor.columnContaining(header, "ngày phát sinh");
        int cLot      = HeaderAnchor.columnContaining(header, "lotno");
        int cRate     = HeaderAnchor.columnContaining(header, "tỷ lệ");
        int cEval     = HeaderAnchor.columnContaining(header, "đánh giá");
        int cOrigin   = HeaderAnchor.columnContaining(header, "nơi phát sinh");
        int cCount    = HeaderAnchor.columnContaining(header, "số lần");
        int cTotalM   = HeaderAnchor.columnContaining(header, "của tháng");
        int cTotalY   = HeaderAnchor.columnContaining(header, "của năm");
        // The row gate below reads MÃ LINH KIỆN + TÊN LỖI: without them EVERY row is skipped, so the
        // table would look empty when it is really unreadable. Report it as such (see return value).
        if (cPart < 0 || cDefect < 0) {
            warnings.add(type + ": header row lost the 'MÃ LINH KIỆN'/'TÊN LỖI' column(s) — table not read");
            log.warn("BTCL sheet: {} header missing part-code/defect anchors — table not read", type);
            return false;
        }

        for (int r = headerRowIdx + 1; r < endExclusive; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String partCode = PoiCells.string(cell(row, cPart));
            String defect   = PoiCells.string(cell(row, cDefect));
            if (isBlank(partCode) && isBlank(defect)) continue; // skip stray/partial rows

            String catRaw = PoiCells.string(cell(row, cCat));
            String category = null;
            if (!isBlank(catRaw)) {
                category = CATEGORY.get(catRaw.trim().toLowerCase(Locale.ROOT));
                if (category == null)
                    warnings.add(type + " row " + (r + 1) + ": unmapped LOẠI LỖI '" + catRaw + "'");
            }

            out.add(new ParsedBtclRow(
                type,
                intAt(row, cStt),
                trimToNull(partCode),
                trimToNull(PoiCells.string(cell(row, cPartName))),
                trimToNull(defect),
                trimToNull(PoiCells.string(cell(row, cSupplier))),
                category,
                sniffDate(row, cDate, type, r, warnings),
                trimToNull(PoiCells.string(cell(row, cLot))),
                trimToNull(PoiCells.string(cell(row, cRate))),
                trimToNull(PoiCells.string(cell(row, cEval))),
                trimToNull(PoiCells.string(cell(row, cOrigin))),
                intAt(row, cCount),
                intAt(row, cTotalM),
                intAt(row, cTotalY),
                r));
        }
        return true;
    }

    private static LocalDate sniffDate(Row row, int col, String type, int r, List<String> warnings) {
        if (col < 0) return null;
        Cell cell = row.getCell(col);
        if (cell == null) return null;
        try {
            if (cell.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell))
                return cell.getLocalDateTimeCellValue().toLocalDate();
            String s = PoiCells.string(cell);
            if (isBlank(s)) return null;
            LocalDate d = parseText(s.trim());
            if (d == null) throw new IllegalArgumentException(s);
            return d;
        } catch (Exception e) {
            warnings.add(type + " row " + (r + 1) + ": unparseable date");
            return null;
        }
    }

    private static LocalDate parseText(String s) {
        for (DateTimeFormatter f : SLASH) {
            try { return LocalDate.parse(s, f); } catch (Exception ignored) { /* try next shape */ }
        }
        return null;
    }

    private static int findTitleRow(Sheet sheet, String needleLower) {
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String a = PoiCells.string(row.getCell(0));
            if (a != null && a.toLowerCase(Locale.ROOT).contains(needleLower)) return r;
        }
        return -1;
    }

    static Sheet sheetContaining(Workbook wb, String needleLower) {
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            Sheet s = wb.getSheetAt(i);
            if (s.getSheetName().trim().toLowerCase(Locale.ROOT).contains(needleLower)) return s;
        }
        return null;
    }

    private static Cell cell(Row row, int col) { return col < 0 ? null : row.getCell(col); }

    private static Integer intAt(Row row, int col) {
        Cell c = cell(row, col);
        if (c == null) return null;
        try {
            if (c.getCellType() == CellType.NUMERIC) return (int) Math.round(c.getNumericCellValue());
            String s = PoiCells.string(c);
            return isBlank(s) ? null : (int) Math.round(Double.parseDouble(s.trim().replace(",", "")));
        } catch (Exception e) { return null; }
    }

    private static boolean isBlank(String s) { return s == null || s.trim().isEmpty(); }
    private static String trimToNull(String s) { return isBlank(s) ? null : s.trim(); }
}

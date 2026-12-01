package com.smtv.dashboard.ipqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Parses a "Máy khò / hàn ống" (WELD) result workbook. Only the result sheet (title contains
 *  "hàn ống"/"khò") is read; the secondary capability "Sheet1" is skipped. One data row = one lot.
 *  Anchors on the "Ngày" header cell and derives column offsets from it. Dimensions are the row-7
 *  header groups except the trailing meta columns; readings are the numeric cells in each group
 *  (①② flattened). The date is the per-row "day.month" cell — DAY and MONTH both from the cell (the
 *  folder mixes months and the in-sheet month label is a stale copy), YEAR from the path, the path's
 *  THÁNG month only a fallback when the cell carries an integer day with no month part; a blank cell
 *  inherits the date above it (carry-forward), and an all-blank column leaves inspectionDate null so
 *  the upserter falls back to the path date. SKU from "Số bản vẽ:", model from "Model:", verdict from
 *  "Phán định", operator from "Người Kiểm tra". seq is a file-level counter per (sku, date, shift). */
@Component
public class IpqcWeldParser {

    private static final Logger log = LoggerFactory.getLogger(IpqcWeldParser.class);
    private static final Pattern DAY_MONTH = Pattern.compile("(\\d{1,2})(?:[.,](\\d{1,2}))?");
    private static final Pattern CA = Pattern.compile("(?iu)ca\\s*(\\d+)");
    private static final Pattern HOUR = Pattern.compile("(?iu)(\\d{1,2})\\s*h");
    private static final List<String> META = List.of("ngoại quan", "phán định", "người", "xác nhận");

    public ParsedResultFile.File parse(byte[] bytes, int year, int fallbackMonth) {
        List<ParsedResultFile.Lot> lots = new ArrayList<>();
        Map<String, Integer> seqByGroup = new HashMap<>();   // file-level: sku|date|shift
        try (Workbook wb = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
            for (Sheet sheet : wb) {
                if (!isWeldSheet(sheet.getSheetName())) continue;      // skip Sheet1 / non-result sheets
                try {
                    lots.addAll(parseSheet(sheet, year, fallbackMonth, seqByGroup));
                } catch (Exception e) {
                    log.warn("WELD: skipping sheet '{}' — {}", sheet.getSheetName(), e.toString());
                }
            }
        } catch (Exception e) {
            throw new IllegalStateException("WELD: cannot open workbook", e);
        }
        return new ParsedResultFile.File(lots);
    }

    private List<ParsedResultFile.Lot> parseSheet(Sheet sheet, int year, int fallbackMonth,
                                                  Map<String, Integer> seqByGroup) {
        Header h = findHeader(sheet);
        if (h == null) return List.of();
        String sku = cellAfterColon(sheet, "bản v");          // "Số bản vẽ: R23A32097001"
        String modelCell = cellAfterColon(sheet, "model");    // "Model: MCA-35T(R)"
        String model = modelCell != null ? modelCell : sheet.getSheetName().trim();
        List<Dim> dims = dimensions(sheet, h);
        if (dims.isEmpty()) return List.of();
        int verdictCol = metaCol(sheet, h, "phán định");
        int operatorCol = metaCol(sheet, h, "người");
        int[] gridCols = IpqcVerdictGrid.columns(sheet, h.row, Math.max(verdictCol, operatorCol), dims.size());

        List<ParsedResultFile.Lot> out = new ArrayList<>();
        LocalDate lastDate = null;
        for (int r = h.row + 3; r <= sheet.getLastRowNum(); r++) {     // header, sample-no, ①② rows, then data
            Row row = sheet.getRow(r);
            if (row == null) continue;
            LocalDate parsed = cellDate(text(row, h.dateCol), year, fallbackMonth);
            if (parsed != null) lastDate = parsed;
            LocalDate date = lastDate;                                 // carry-forward; may be null until first date
            String shift = normalizeShift(text(row, h.shiftCol));
            List<ParsedResultFile.Item> items = new ArrayList<>();
            boolean anyNonZero = false;
            for (int di = 0; di < dims.size(); di++) {
                Dim d = dims.get(di);
                List<BigDecimal> reads = new ArrayList<>();
                for (int c = d.startCol; c <= d.endCol; c++) {
                    BigDecimal v = PoiCells.numeric(row.getCell(c));
                    if (v != null) { reads.add(v); if (v.signum() != 0) anyNonZero = true; }
                }
                if (reads.isEmpty()) continue;
                String dimVerdict = di < gridCols.length
                    ? IpqcResultValues.verdictGlyph(text(row, gridCols[di]))
                    : null;
                items.add(new ParsedResultFile.Item(null, d.name, "dim", d.std, d.unit,
                    d.nominal, d.lsl, d.usl, dimVerdict, reads));
            }
            if (items.isEmpty() || !anyNonZero) continue;             // empty/all-zero padding row → no lot
            String groupKey = sku + "|" + date + "|" + shift;
            int seq = seqByGroup.merge(groupKey, 1, Integer::sum) - 1;
            out.add(new ParsedResultFile.Lot(sku, model, shift, verdict(row, verdictCol),
                operatorCol >= 0 ? text(row, operatorCol).trim() : null, null, null, items, date, seq));
        }
        return out;
    }

    private record Header(int row, int dateCol, int shiftCol, int firstDimCol) {}
    private record Dim(int startCol, int endCol, String name, String std, String unit,
                       BigDecimal nominal, BigDecimal lsl, BigDecimal usl) {}

    /** Find the table header by its "Ngày" cell in cols A–C; the shift col is next, dims start after.
     *  Accept when the next col reads "Thời gian" OR the dim col already holds a header. */
    private Header findHeader(Sheet sheet) {
        for (int r = 0; r <= Math.min(14, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c <= 2; c++) {
                if (!norm(text(row, c)).equals("ngày")) continue;
                int shiftCol = c + 1, firstDim = c + 2;
                boolean shiftOk = norm(text(row, shiftCol)).contains("thời gian");
                boolean dimOk = !text(row, firstDim).trim().isBlank();
                if (shiftOk || dimOk) return new Header(r, c, shiftCol, firstDim);
            }
        }
        return null;
    }

    /** Header cells from the first dim column onward; each spans to the next header cell. Stop at the
     *  trailing meta block; skip stray numeric-only headers. */
    private List<Dim> dimensions(Sheet sheet, Header h) {
        Row hr = sheet.getRow(h.row);
        Row sampleRow = sheet.getRow(h.row + 1);
        int last = Math.max(hr.getLastCellNum(), sampleRow != null ? sampleRow.getLastCellNum() : 0);
        List<Integer> cols = new ArrayList<>();
        List<String> names = new ArrayList<>();
        for (int c = h.firstDimCol; c < last; c++) {
            String t = text(hr, c).trim();
            if (!t.isBlank()) { cols.add(c); names.add(t); }
        }
        List<Dim> dims = new ArrayList<>();
        for (int i = 0; i < cols.size(); i++) {
            String name = names.get(i);
            if (isMeta(name)) break;                       // trailing meta block → stop
            int start = cols.get(i);
            int end = (i + 1 < cols.size() ? cols.get(i + 1) : last) - 1;
            if (name.chars().noneMatch(Character::isLetter)) continue;   // stray numeric header → skip
            var spec = IpqcResultValues.specFromStd(name).orElse(null);
            dims.add(new Dim(start, end, name, name,
                spec != null ? spec.unit() : null,
                spec != null ? spec.nominal() : null,
                spec != null ? spec.lsl() : null,
                spec != null ? spec.usl() : null));
        }
        return dims;
    }

    private int metaCol(Sheet sheet, Header h, String keyword) {
        Row hr = sheet.getRow(h.row);
        for (int c = h.firstDimCol; c < hr.getLastCellNum(); c++)
            if (norm(text(hr, c)).contains(keyword)) return c;
        return -1;
    }

    /** A per-row date: DAY + MONTH from the "day.month" cell, YEAR from the path. When the cell has an
     *  integer day with no fractional month, use the path's THÁNG month as the fallback. */
    private LocalDate cellDate(String raw, int year, int fallbackMonth) {
        if (raw == null) return null;
        Matcher m = DAY_MONTH.matcher(raw.trim());
        if (!m.find()) return null;
        int day = Integer.parseInt(m.group(1));
        int month = m.group(2) != null ? Integer.parseInt(m.group(2)) : fallbackMonth;
        if (day < 1 || day > 31 || month < 1 || month > 12) return null;
        try { return LocalDate.of(year, month, day); } catch (Exception e) { return null; }
    }

    /** The text after the first ':' of the first cell (rows 0–8) whose normalized text contains the
     *  keyword, e.g. "Số bản vẽ: R23A32097001" → "R23A32097001". Null when absent. */
    private String cellAfterColon(Sheet sheet, String keyword) {
        for (int r = 0; r <= Math.min(8, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String raw = text(row, c);
                if (norm(raw).contains(keyword)) {
                    String[] parts = raw.split(":", 2);
                    if (parts.length > 1 && !parts[1].trim().isBlank()) return parts[1].trim();
                }
            }
        }
        return null;
    }

    /** Canonicalize the shift: collapse whitespace, unify "ca1"/"ca 1" → "Ca 1" and "9 h"/"9H" → "9h".
     *  Blank → NA. */
    private String normalizeShift(String raw) {
        if (raw == null) return "NA";
        String s = raw.split("\\n", 2)[0].trim().replaceAll("\\s+", " ");
        if (s.isBlank()) return "NA";
        Matcher ca = CA.matcher(s);
        if (ca.find()) return "Ca " + ca.group(1);
        Matcher hh = HOUR.matcher(s);
        if (hh.find()) return hh.group(1) + "h";
        return s;
    }

    private String verdict(Row row, int col) {
        if (col < 0) return "OK";
        return IpqcResultValues.isFailMark(text(row, col).trim()) ? "NG" : "OK";
    }

    private static boolean isWeldSheet(String name) {
        String n = norm(name);
        return n.contains("hàn ống") || n.contains("khò");
    }

    private static String text(Row row, int col) {
        if (row == null) return "";
        String s = PoiCells.string(row.getCell(col));
        return s == null ? "" : s;
    }

    private static boolean isMeta(String name) {
        String n = norm(name);
        return META.stream().anyMatch(n::contains);
    }

    private static String norm(String s) {
        return Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).trim();
    }
}

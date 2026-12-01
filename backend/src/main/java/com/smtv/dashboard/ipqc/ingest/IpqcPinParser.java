package com.smtv.dashboard.ipqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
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

/** Parses a "Máy dập chân pin" (PIN) result workbook. One sheet = one model; one data row = one lot.
 *  Anchors on the "Ngày" header cell (col A or B, sheet-dependent) and derives column offsets from it
 *  — never fixed coordinates. Dimensions are the header groups except the trailing meta columns and
 *  stray numeric-only headers; readings are the numeric cells in each group (①② flattened); the date's
 *  DAY is the merged Ngày cell while MONTH+YEAR come from the path (the cell stores day.month as a float
 *  that drops trailing zeros); shift is the next column (normalized); verdict is "Phán định"; operator
 *  is "Người Kiểm tra". seq is a file-level counter per (sku, bobin, date, shift): one pin drawing feeds
 *  several models, each on its own bobin, and the bobin is part of the lot key (V80). */
@Component
public class IpqcPinParser {

    private static final Logger log = LoggerFactory.getLogger(IpqcPinParser.class);
    private static final Pattern LEADING_INT = Pattern.compile("(\\d{1,2})");
    private static final Pattern CA = Pattern.compile("(?iu)ca\\s*(\\d+)");
    private static final Pattern HOUR = Pattern.compile("(?iu)(\\d{1,2})\\s*h");
    // Model in the sheet title: "… KIỂM TRA CHÂN PIN SAU KHI GIA CÔNG 35AC" → "35AC".
    private static final Pattern TITLE_MODEL = Pattern.compile("(?iu)gia\\s*c[ôo]ng\\s+(.+)$");
    // A bare drawing number ("H09000000092", "K20A26097001"): one token, letters/digits/dashes only.
    private static final Pattern DRAWING_NO = Pattern.compile("[A-Za-z0-9][A-Za-z0-9-]{5,}");
    private static final List<String> META = List.of("ngoại quan", "phán định", "người", "xác nhận");

    public ParsedResultFile.File parse(byte[] bytes, int year, int month) {
        List<ParsedResultFile.Lot> lots = new ArrayList<>();
        Map<String, Integer> seqByGroup = new HashMap<>();   // file-level: sku|bobin|date|shift
        try (Workbook wb = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
            for (Sheet sheet : wb) {
                try {
                    lots.addAll(parseSheet(sheet, year, month, seqByGroup));
                } catch (Exception e) {
                    log.warn("PIN: skipping sheet '{}' — {}", sheet.getSheetName(), e.toString());
                }
            }
        } catch (Exception e) {
            throw new IllegalStateException("PIN: cannot open workbook", e);
        }
        return new ParsedResultFile.File(lots);
    }

    private List<ParsedResultFile.Lot> parseSheet(Sheet sheet, int year, int month,
                                                  Map<String, Integer> seqByGroup) {
        Header h = findHeader(sheet);
        if (h == null) return List.of();               // not a PIN table sheet
        String model = model(sheet);
        String bobin = drawing(sheet, "bobin");
        String pin = drawing(sheet, "pin");
        String sku = sku(pin, bobin, model);
        List<Dim> dims = dimensions(sheet, h);
        if (dims.isEmpty()) return List.of();
        int phanDinhCol = metaCol(sheet, h, "phán định");
        int operatorCol = metaCol(sheet, h, "người");
        int afterCol = Math.max(phanDinhCol, operatorCol);
        int[] gridCols = IpqcVerdictGrid.columns(sheet, h.row, afterCol, dims.size());
        Map<Integer, LocalDate> rowDates = mergedDates(sheet, h.dateCol, year, month);

        List<ParsedResultFile.Lot> out = new ArrayList<>();
        for (int r = h.row + 3; r <= sheet.getLastRowNum(); r++) {   // header, sample-no, ①② rows, then data
            Row row = sheet.getRow(r);
            if (row == null) continue;
            LocalDate date = rowDates.get(r);
            if (date == null) continue;                // block with no date → padding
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
            if (items.isEmpty() || !anyNonZero) continue;   // note row / all-zero padding → no lot
            String groupKey = sku + "|" + bobin + "|" + date + "|" + shift;
            int seq = seqByGroup.merge(groupKey, 1, Integer::sum) - 1;
            out.add(new ParsedResultFile.Lot(sku, model, shift, verdict(row, phanDinhCol),
                operatorCol >= 0 ? text(row, operatorCol).trim() : null, null, null, items, date, seq,
                bobin, pin, null));
        }
        return out;
    }

    private record Header(int row, int dateCol, int shiftCol, int firstDimCol) {}
    private record Dim(int startCol, int endCol, String name, String std, String unit,
                       BigDecimal nominal, BigDecimal lsl, BigDecimal usl) {}

    /** Find the table header by its "Ngày" cell in cols A–C; the shift col is next, dims start after.
     *  Accept when the next col reads "Thời gian" OR the dim col already holds a header (tolerates the
     *  one sheet whose "Thời gian" label is a corrupt formula). */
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

    /** Header cells from the first dim column onward, aligned to the sample numbers; each spans to the
     *  next header cell. Stop at the trailing meta block; skip stray numeric-only headers (data-entry
     *  typos like "25"). */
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
        alignToSampleNumbers(sheet, h, cols, names);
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

    /** A name header can sit a column right of its dimension's first reading (real 35AC sheet: "2.Chiều
     *  cao" over O:X, sample "1" and first reading in N). The sample-number row is the reliable boundary:
     *  each dimension restarts at "1". Moves the name-header columns onto those "1"s only when the row
     *  pairs one-to-one with the dimensions; otherwise the name headers stand. */
    private void alignToSampleNumbers(Sheet sheet, Header h, List<Integer> cols, List<String> names) {
        List<Integer> measured = new ArrayList<>();    // indexes into cols/names, stray numerics excluded
        int limit = -1;
        for (int i = 0; i < names.size(); i++) {
            if (isMeta(names.get(i))) { limit = cols.get(i); break; }
            if (names.get(i).chars().anyMatch(Character::isLetter)) measured.add(i);
        }
        if (limit < 0 || measured.isEmpty()) return;
        for (int r = h.row + 1; r <= h.row + 6; r++) {
            Row row = sheet.getRow(r);
            if (row == null || !isOne(row.getCell(h.firstDimCol))) continue;
            List<Integer> ones = new ArrayList<>();
            for (int c = h.firstDimCol; c < limit; c++) if (isOne(row.getCell(c))) ones.add(c);
            if (ones.size() == measured.size())
                for (int i = 0; i < ones.size(); i++) cols.set(measured.get(i), ones.get(i));
            return;
        }
    }

    private static boolean isOne(Cell cell) {
        BigDecimal v = PoiCells.numeric(cell);
        return v != null && v.compareTo(BigDecimal.ONE) == 0;
    }

    private int metaCol(Sheet sheet, Header h, String keyword) {
        Row hr = sheet.getRow(h.row);
        for (int c = h.firstDimCol; c < hr.getLastCellNum(); c++)
            if (norm(text(hr, c)).contains(keyword)) return c;
        return -1;
    }

    /** Each data row's date: DAY from the merged Ngày cell, MONTH+YEAR from the path. */
    private Map<Integer, LocalDate> mergedDates(Sheet sheet, int dateCol, int year, int month) {
        Map<Integer, LocalDate> out = new HashMap<>();
        for (CellRangeAddress mr : sheet.getMergedRegions()) {
            if (mr.getFirstColumn() > dateCol || mr.getLastColumn() < dateCol) continue;
            // The value lives in the region's first cell, which may be left of dateCol (50TC merges A:B).
            LocalDate d = dayDate(textAt(sheet, mr.getFirstRow(), mr.getFirstColumn()), year, month);
            if (d == null) continue;
            for (int r = mr.getFirstRow(); r <= mr.getLastRow(); r++) out.put(r, d);
        }
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            if (out.containsKey(r)) continue;
            LocalDate d = dayDate(textAt(sheet, r, dateCol), year, month);
            if (d != null) out.put(r, d);
        }
        return out;
    }

    private LocalDate dayDate(String raw, int year, int month) {
        if (raw == null) return null;
        Matcher m = LEADING_INT.matcher(raw.trim());
        if (!m.find()) return null;
        int day = Integer.parseInt(m.group(1));
        if (day < 1 || day > 31) return null;
        try { return LocalDate.of(year, month, day); } catch (Exception e) { return null; }
    }

    /** The drawing number shown as "Mã bản vẽ". Prefer the PIN drawing ("Bản vẽ pin"); a sheet that
     *  names no pin drawing at all falls back to the bobin drawing, then the model. */
    private String sku(String pin, String bobin, String fallback) {
        if (pin != null) return pin;
        if (bobin != null) return bobin;
        return fallback;
    }

    /** Value after ':' of the first "Bản vẽ &lt;which&gt;" label cell (rows 0–8) with a non-blank value.
     *  When the label cell ends at ':' the value sits in a cell of its own to the right (the real 50TC
     *  sheet: "Bản vẽ pin :" in B5, "H09000000092" in E5) — take the first non-blank cell after it if it
     *  reads as a drawing number. Null when the label is absent or names nothing. "bobin" never contains
     *  "pin", and the only "bản v" + "pin" cell is the pin-drawing label, so the selectors don't cross. */
    private String drawing(Sheet sheet, String which) {
        for (int r = 0; r <= Math.min(8, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String t = norm(text(row, c));
                if (t.contains("bản v") && t.contains(which)) {
                    String[] parts = text(row, c).split(":", 2);
                    if (parts.length > 1 && !parts[1].trim().isBlank()) return parts[1].trim();
                    String right = firstNonBlankAfter(row, c);
                    if (right != null && DRAWING_NO.matcher(right).matches()) return right;
                }
            }
        }
        return null;
    }

    private static String firstNonBlankAfter(Row row, int col) {
        for (int c = col + 1; c < row.getLastCellNum(); c++) {
            String t = text(row, c).trim();
            if (!t.isBlank()) return t;
        }
        return null;
    }

    /** Model: prefer the sheet TITLE ("… SAU KHI GIA CÔNG 35AC") — it is cleaner and authoritative than
     *  the tab name, which in real files carries noise (a trailing ".", an Excel-truncated "(iqc)",
     *  revision "(2)/(3)", mixed case). "®" is normalized to "(R)". The title omits revision suffixes, so
     *  "50TC(2)" merges into "50TC". A tab/title conflict (tab "15TC" vs title "15TL") trusts the title.
     *  When the title has no parseable model (a few sheets), fall back to the cleaned tab-name suffix. */
    private String model(Sheet sheet) {
        String fromTitle = modelFromTitle(sheet);
        if (fromTitle != null && !fromTitle.isBlank()) return normalizeModel(fromTitle);
        return normalizeModel(modelFromSheetName(sheet.getSheetName()));
    }

    /** The model token after "GIA CÔNG" in the title cell (rows 0–4, the one carrying "chân pin"). */
    private String modelFromTitle(Sheet sheet) {
        for (int r = 0; r <= Math.min(4, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String raw = text(row, c);
                if (raw.isBlank() || !norm(raw).contains("chân pin")) continue;
                String full = Normalizer.normalize(raw, Normalizer.Form.NFC).replace('\n', ' ').trim();
                Matcher m = TITLE_MODEL.matcher(full);
                if (m.find() && !m.group(1).isBlank()) return m.group(1).trim();
            }
        }
        return null;
    }

    /** Fallback when the title is unparseable: the tab-name suffix, minus the "Bảng kiểm tra chèn pin"
     *  prefix and a trailing " iqc" process qualifier. */
    private String modelFromSheetName(String sheetName) {
        String s = Normalizer.normalize(sheetName, Normalizer.Form.NFC).trim();
        s = s.replaceAll("(?iu)^bảng\\s+(kiểm\\s+tra|ktra)\\s+chèn\\s+pin", "").trim();
        s = s.replaceAll("(?iu)\\s+iqc$", "").trim();
        return s.isBlank() ? sheetName.trim() : s;
    }

    private static String normalizeModel(String s) {
        return s == null ? null : s.replace("®", "(R)").trim();
    }

    /** Canonicalize the shift: take the part before any embedded date newline, collapse whitespace,
     *  and unify "ca1"/"ca 1" → "Ca 1" and "9 h"/"9h" → "9h". Blank → NA. */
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

    private static String text(Row row, int col) {
        if (row == null) return "";
        String s = PoiCells.string(row.getCell(col));
        return s == null ? "" : s;
    }

    private static String textAt(Sheet sheet, int r, int c) {
        Row row = sheet.getRow(r);
        return text(row, c);
    }

    private static boolean isMeta(String name) {
        String n = norm(name);
        return META.stream().anyMatch(n::contains);
    }

    private static String norm(String s) {
        return Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).trim();
    }
}

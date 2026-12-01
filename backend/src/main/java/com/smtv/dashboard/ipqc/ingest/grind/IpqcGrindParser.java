package com.smtv.dashboard.ipqc.ingest.grind;

import com.smtv.dashboard.ipqc.ingest.ParsedResultFile;
import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses one rev-A1 "BẢNG ĐIỀU TRA LINH KIỆN MÀI" (.xls) phiếu into 0 or 1 lot (spec §3-§5).
 * Everything is located by label, never by fixed column: ROTOR (4 OUT) and ARMATURE (3 OUT)
 * sheets differ in width. Verdicts for the three spec'd items are computed by {@link GrindJudge}
 * from the Spec row; the file's own ○/△/X cells are used only for an item whose spec cannot be
 * read, and only for samples that actually have data (empty rows show a formula-driven "X").
 */
@Component
public class IpqcGrindParser {

    private static final Logger log = LoggerFactory.getLogger(IpqcGrindParser.class);

    public static final String FORM_CODE = "F02-Q-QC-PR-001 A1";
    public static final String FLAT_BEFORE = "Độ phẳng trước mài";
    public static final String FLAT_AFTER = "Độ phẳng sau mài";
    public static final String GRIND = "Lượng cắt mài";
    public static final String THICK_BEFORE = "Độ dày trước mài";
    public static final String THICK_AFTER = "Độ dày sau mài";

    private static final int SAMPLES = 10;
    private static final int POINTS = 3;
    private static final String[] CIRCLED = {" ①", " ②", " ③"};
    private static final Pattern PRESSURE = Pattern.compile("(?iu)áp\\s*lực\\s*mài\\s*(\\d)\\s*[:：]");
    private static final Pattern DATE = Pattern.compile("(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4})");

    public static String flatOut(String side, int k) {
        return side + " – OUT" + k;
    }

    public ParsedResultFile.File parse(byte[] bytes) {
        Workbook wb;
        try {
            wb = WorkbookFactory.create(new ByteArrayInputStream(bytes));
        } catch (Exception e) {
            throw new IllegalStateException("GRIND: cannot open workbook", e);
        }
        try (wb) {
            if (wb.getNumberOfSheets() == 0) {
                return new ParsedResultFile.File(List.of());
            }
            ParsedResultFile.Lot lot = parseSheet(wb.getSheetAt(0));
            return new ParsedResultFile.File(lot == null ? List.of() : List.of(lot));
        } catch (java.io.IOException e) {
            throw new IllegalStateException("GRIND: cannot close workbook", e);
        }
    }

    private record Group(List<Integer> outs, int total) {}

    private record Layout(int h, Group before, Group after, int[] thick, Map<String, Integer> judgeCols) {}

    private ParsedResultFile.Lot parseSheet(Sheet sheet) {
        if (!isRevA1(sheet)) {
            log.info("GRIND: not rev A1 — skipping");
            return null;
        }
        int specRow = rowWithCell(sheet, "spec", sheet.getLastRowNum());
        Layout lay = layout(sheet);
        if (specRow < 0 || lay == null) {
            log.info("GRIND: not rev A1 — skipping");
            return null;
        }
        int h = lay.h;

        // measurement matrices, index = sample-1
        BigDecimal[][] flatBefore = new BigDecimal[SAMPLES][];
        BigDecimal[][] flatAfter = new BigDecimal[SAMPLES][];
        BigDecimal[][] thickBefore = new BigDecimal[SAMPLES][POINTS];
        BigDecimal[][] thickAfter = new BigDecimal[SAMPLES][POINTS];
        boolean any = false;
        for (int s = 0; s < SAMPLES; s++) {
            flatBefore[s] = flatRow(sheet, h + 1 + s, lay.before);
            flatAfter[s] = flatRow(sheet, h + 1 + s, lay.after);
            for (int p = 0; p < POINTS; p++) {
                thickBefore[s][p] = num(sheet, h + 1 + s, lay.thick[p]);
                thickAfter[s][p] = num(sheet, h + 1 + SAMPLES + s, lay.thick[p]);
            }
            any |= hasAny(flatBefore[s]) || hasAny(flatAfter[s])
                    || hasAny(thickBefore[s]) || hasAny(thickAfter[s]);
        }
        if (!any) {
            log.info("GRIND: rev A1 phiếu has no measurements — skipping");
            return null;
        }

        Map<String, Object> extra = new LinkedHashMap<>();
        Map<String, String> header = header(sheet, h);
        String sku = header.get("sku");
        if (sku == null) {
            log.warn("GRIND: no 'Mã' on phiếu — skipping");
            return null;
        }
        for (String k : List.of("lotNo", "drawingVer", "supplier", "grindTime", "runTime",
                "pressure1", "pressure2", "speed")) {
            if (header.get(k) != null) extra.put(k, header.get(k));
        }
        extra.put("outCount", lay.before.outs.size());
        int contentRow = rowWithCell(sheet, "nội dung", h);
        int toolRow = rowWithCell(sheet, "dụng cụ đo", h);
        Map<String, String> tools = new LinkedHashMap<>();
        int[] itemCol = new int[3];
        String[] itemNames = {FLAT_BEFORE, FLAT_AFTER, GRIND};
        for (int i = 0; i < 3; i++) {
            itemCol[i] = colWithText(sheet.getRow(contentRow), itemNames[i]);
            String tool = itemCol[i] < 0 || toolRow < 0 ? null : text(sheet, toolRow, itemCol[i]);
            if (tool != null) tools.put(itemNames[i], tool);
        }
        extra.put("tools", tools);

        // per-sample values judged for the three spec'd items
        List<List<BigDecimal>> flatBeforeVals = new ArrayList<>();
        List<List<BigDecimal>> flatAfterVals = new ArrayList<>();
        List<List<BigDecimal>> grindVals = new ArrayList<>();
        BigDecimal[] grindReadings = new BigDecimal[SAMPLES * POINTS];
        for (int s = 0; s < SAMPLES; s++) {
            flatBeforeVals.add(total(flatBefore[s]));
            flatAfterVals.add(total(flatAfter[s]));
            List<BigDecimal> diffs = new ArrayList<>();
            for (int p = 0; p < POINTS; p++) {
                if (thickBefore[s][p] != null && thickAfter[s][p] != null) {
                    BigDecimal d = thickBefore[s][p].subtract(thickAfter[s][p]);
                    grindReadings[s * POINTS + p] = d;
                    diffs.add(d);
                }
            }
            grindVals.add(diffs);
        }

        Map<String, List<String>> fileMarks = new LinkedHashMap<>();
        List<GrindJudge.Mark> itemMarks = new ArrayList<>();
        List<ParsedResultFile.Item> items = new ArrayList<>();
        List<List<List<BigDecimal>>> perSample = List.of(flatBeforeVals, flatAfterVals, grindVals);
        for (int i = 0; i < 3; i++) {
            String stdText = itemCol[i] < 0 ? null : text(sheet, specRow, itemCol[i]);
            Optional<GrindJudge.GrindSpec> spec = GrindJudge.parseSpec(stdText);
            List<GrindJudge.Mark> marks = new ArrayList<>();
            List<String> symbols = new ArrayList<>();
            boolean usedFallback = false;
            for (int s = 0; s < SAMPLES; s++) {
                List<BigDecimal> vals = perSample.get(i).get(s);
                String symbol = null;
                if (!vals.isEmpty()) {
                    if (spec.isPresent()) {
                        marks.add(GrindJudge.judge(vals, spec.get()));
                    } else {
                        usedFallback = true;
                        Integer jc = lay.judgeCols.get(itemNames[i]);
                        symbol = jc == null ? null : text(sheet, h + 1 + s, jc);
                        marks.add(GrindJudge.Mark.ofSymbol(symbol));
                    }
                }
                symbols.add(symbol);
            }
            if (usedFallback) {
                fileMarks.put(itemNames[i], symbols);
            }
            GrindJudge.Mark worst = GrindJudge.worst(marks);
            itemMarks.add(worst);
            BigDecimal[] readings = i == 0 ? singleColumn(flatBeforeVals)
                    : i == 1 ? singleColumn(flatAfterVals) : grindReadings;
            items.add(new ParsedResultFile.Item(null, itemNames[i], "dim", stdText, "mm", null,
                    spec.map(GrindJudge.GrindSpec::min).orElse(null),
                    spec.map(GrindJudge.GrindSpec::max).orElse(null),
                    worst == null ? null : worst.verdict(), listOf(readings)));
        }
        if (!fileMarks.isEmpty()) extra.put("fileMarks", fileMarks);
        List<String> missing = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            if (items.get(i).readings().stream().allMatch(java.util.Objects::isNull)) missing.add(itemNames[i]);
        }
        if (!missing.isEmpty()) {
            log.warn("IPQC GRIND: sku={} partial phiếu, missing: {}", sku, missing);
        }

        for (int k = 0; k < lay.before.outs.size(); k++) {
            items.add(display(flatOut(FLAT_BEFORE, k + 1), column(flatBefore, k)));
        }
        for (int k = 0; k < lay.after.outs.size(); k++) {
            items.add(display(flatOut(FLAT_AFTER, k + 1), column(flatAfter, k)));
        }
        for (int p = 0; p < POINTS; p++) {
            items.add(display(THICK_BEFORE + CIRCLED[p], column(thickBefore, p)));
        }
        for (int p = 0; p < POINTS; p++) {
            items.add(display(THICK_AFTER + CIRCLED[p], column(thickAfter, p)));
        }

        GrindJudge.Mark lotMark = GrindJudge.worst(itemMarks);
        String verdict = lotMark == GrindJudge.Mark.NG ? "NG" : "OK";
        String machine = header.get("machineNo");
        return new ParsedResultFile.Lot(sku.toUpperCase(Locale.ROOT), header.get("model"), null, verdict,
                header.get("operator"), FORM_CODE, machine == null ? "" : machine, items,
                parseDate(sheet, h), 0, null, null, extra);
    }

    // ---- layout -----------------------------------------------------------------------------

    private boolean isRevA1(Sheet sheet) {
        Row r = sheet.getRow(sheet.getFirstRowNum());
        if (r == null) return false;
        for (Cell c : r) {
            String t = norm(PoiCells.string(c));
            if (t != null && t.contains("f02-q-qc-pr-001") && t.endsWith("a1")) return true;
        }
        return false;
    }

    private Layout layout(Sheet sheet) {
        int h = rowWithCell(sheet, "out1", sheet.getLastRowNum() + 1);
        if (h < 0 || colWithText(sheet.getRow(h), "no") < 0) return null;
        Row row = sheet.getRow(h);
        List<Group> groups = new ArrayList<>();
        List<Integer> outs = new ArrayList<>();
        int[] thick = {-1, -1, -1};
        Map<String, Integer> judge = new LinkedHashMap<>();
        for (int c = row.getFirstCellNum(); c >= 0 && c < row.getLastCellNum(); c++) {
            String t = text(sheet, h, c);
            String n = norm(t);
            if (n == null) continue;
            if (n.startsWith("out")) {
                outs.add(c);
            } else if (n.equals("tổng")) {
                groups.add(new Group(outs, c));
                outs = new ArrayList<>();
            } else if (n.equals("①")) thick[0] = c;
            else if (n.equals("②")) thick[1] = c;
            else if (n.equals("③")) thick[2] = c;
            else for (String label : List.of(FLAT_BEFORE, FLAT_AFTER, GRIND)) {
                if (n.equals(norm(label))) judge.put(label, c);   // last occurrence wins
            }
        }
        if (groups.size() < 2 || thick[0] < 0 || thick[1] < 0 || thick[2] < 0) return null;
        return new Layout(h, groups.get(0), groups.get(1), thick, judge);
    }

    // ---- header -----------------------------------------------------------------------------

    private Map<String, String> header(Sheet sheet, int h) {
        Map<String, String> out = new LinkedHashMap<>();
        boolean operatorSeen = false;
        for (int r = sheet.getFirstRowNum() + 1; r < h; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = row.getFirstCellNum(); c >= 0 && c < row.getLastCellNum(); c++) {
                String t = text(sheet, r, c);
                String n = norm(t);
                if (n == null) continue;
                if (n.startsWith("người kiểm tra")) {
                    if (!operatorSeen) {   // first label only: the 2nd one is the approver block
                        operatorSeen = true;
                        putIfPresent(out, "operator", nextNonBlank(sheet, r, c));
                    }
                } else if (n.startsWith("mã") && n.substring(2).stripLeading().startsWith(":")
                        || n.startsWith("mã") && n.substring(2).stripLeading().startsWith("：")) {
                    putIfPresent(out, "sku", afterColon(t));
                } else if (n.startsWith("tên sản phẩm")) putIfPresent(out, "model", afterColon(t));
                else if (n.startsWith("số bản vẽ")) putIfPresent(out, "drawingVer", afterColon(t));
                else if (n.startsWith("lotno")) putIfPresent(out, "lotNo", afterColon(t));
                else if (n.startsWith("máy mài")) {
                    if (!out.containsKey("machineNo")) out.put("machineNo", orEmpty(afterColon(t)));
                } else if (n.startsWith("tgian mài")) putIfPresent(out, "grindTime", afterColon(t));
                else if (n.startsWith("t.gian chạy")) putIfPresent(out, "runTime", afterColon(t));
                else if (n.startsWith("ncc")) putIfPresent(out, "supplier", afterColon(t));
                else if (n.startsWith("tốc độ mài")) putIfPresent(out, "speed", afterColon(t));
                else if (n.startsWith("áp lực mài")) pressures(out, t);
            }
        }
        return out;
    }

    /** "Áp lực mài 1: <v1> Áp lực mài 2: <v2>" lives in one cell. */
    private void pressures(Map<String, String> out, String t) {
        Matcher m = PRESSURE.matcher(t);
        List<int[]> spans = new ArrayList<>();
        List<String> ids = new ArrayList<>();
        while (m.find()) {
            spans.add(new int[]{m.start(), m.end()});
            ids.add(m.group(1));
        }
        for (int i = 0; i < spans.size(); i++) {
            int end = i + 1 < spans.size() ? spans.get(i + 1)[0] : t.length();
            String v = t.substring(spans.get(i)[1], end).trim();
            if (!v.isEmpty()) out.putIfAbsent("pressure" + ids.get(i), v);
        }
    }

    private LocalDate parseDate(Sheet sheet, int h) {
        for (int r = sheet.getFirstRowNum() + 1; r < h; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = row.getFirstCellNum(); c >= 0 && c < row.getLastCellNum(); c++) {
                String n = norm(text(sheet, r, c));
                if (n != null && n.startsWith("ngày kiểm tra")) {          // first occurrence only
                    Cell v = nextNonBlankCell(sheet, r, c);
                    if (v == null) return null;
                    LocalDate d = PoiCells.date(v);
                    if (d != null) return d;
                    String s = PoiCells.string(v);
                    Matcher m = s == null ? null : DATE.matcher(s);
                    if (m != null && m.find()) {
                        try {
                            return LocalDate.of(Integer.parseInt(m.group(3)),
                                    Integer.parseInt(m.group(2)), Integer.parseInt(m.group(1)));
                        } catch (RuntimeException e) {
                            return null;
                        }
                    }
                    return null;
                }
            }
        }
        return null;
    }

    // ---- cell helpers -----------------------------------------------------------------------

    private static String text(Sheet sheet, int r, int c) {
        Row row = sheet.getRow(r);
        if (row == null || c < 0) return null;
        String s = PoiCells.string(row.getCell(c));
        return s == null ? null : Normalizer.normalize(s, Normalizer.Form.NFC);
    }

    private static BigDecimal num(Sheet sheet, int r, int c) {
        Row row = sheet.getRow(r);
        return row == null || c < 0 ? null : PoiCells.numeric(row.getCell(c));
    }

    private static String norm(String s) {
        return s == null ? null : s.strip().toLowerCase(Locale.ROOT);
    }

    private static String afterColon(String t) {
        int i = indexOfColon(t);
        if (i < 0) return null;
        String v = t.substring(i + 1).trim();
        return v.isEmpty() ? null : v;
    }

    private static int indexOfColon(String t) {
        int a = t.indexOf(':');
        int b = t.indexOf('：');
        return a < 0 ? b : b < 0 ? a : Math.min(a, b);
    }

    private static String nextNonBlank(Sheet sheet, int r, int c) {
        Cell cell = nextNonBlankCell(sheet, r, c);
        return cell == null ? null : PoiCells.string(cell);
    }

    private static Cell nextNonBlankCell(Sheet sheet, int r, int c) {
        Row row = sheet.getRow(r);
        for (int k = c + 1; row != null && k < row.getLastCellNum(); k++) {
            if (PoiCells.string(row.getCell(k)) != null) return row.getCell(k);
        }
        return null;
    }

    private static void putIfPresent(Map<String, String> m, String k, String v) {
        if (v != null && !v.isBlank()) m.putIfAbsent(k, v.trim());
    }

    private static String orEmpty(String s) {
        return s == null ? "" : s.trim();
    }

    /** First row (before {@code limit}) holding a cell whose text equals {@code label}. */
    private static int rowWithCell(Sheet sheet, String label, int limit) {
        for (int r = sheet.getFirstRowNum(); r < limit && r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row != null && colWithText(row, label) >= 0) return r;
        }
        return -1;
    }

    private static int colWithText(Row row, String label) {
        if (row == null) return -1;
        String want = norm(Normalizer.normalize(label, Normalizer.Form.NFC));
        for (int c = row.getFirstCellNum(); c >= 0 && c < row.getLastCellNum(); c++) {
            String t = PoiCells.string(row.getCell(c));
            if (t != null && norm(Normalizer.normalize(t, Normalizer.Form.NFC)).equals(want)) return c;
        }
        return -1;
    }

    // ---- measurement helpers ----------------------------------------------------------------

    /** [OUT1..OUTn, Tổng] for one sample row. */
    private static BigDecimal[] flatRow(Sheet sheet, int r, Group g) {
        BigDecimal[] v = new BigDecimal[g.outs.size() + 1];
        for (int k = 0; k < g.outs.size(); k++) v[k] = num(sheet, r, g.outs.get(k));
        v[g.outs.size()] = num(sheet, r, g.total);
        return v;
    }

    private static boolean hasAny(BigDecimal[] v) {
        for (BigDecimal b : v) if (b != null) return true;
        return false;
    }

    private static List<BigDecimal> total(BigDecimal[] flatRow) {
        BigDecimal t = flatRow[flatRow.length - 1];
        return t == null ? List.of() : List.of(t);
    }

    private static BigDecimal[] singleColumn(List<List<BigDecimal>> vals) {
        BigDecimal[] out = new BigDecimal[SAMPLES];
        for (int s = 0; s < SAMPLES; s++) out[s] = vals.get(s).isEmpty() ? null : vals.get(s).get(0);
        return out;
    }

    private static BigDecimal[] column(BigDecimal[][] rows, int k) {
        BigDecimal[] out = new BigDecimal[SAMPLES];
        for (int s = 0; s < SAMPLES; s++) out[s] = rows[s][k];
        return out;
    }

    private static List<BigDecimal> listOf(BigDecimal[] a) {
        return new ArrayList<>(java.util.Arrays.asList(a));
    }

    private static ParsedResultFile.Item display(String name, BigDecimal[] readings) {
        return new ParsedResultFile.Item(null, name, "dim", null, "mm", null, null, null, null,
                listOf(readings));
    }
}

package com.smtv.dashboard.mold.ingest;

import com.smtv.dashboard.iqc.ingest.excel.HeaderAnchor;
import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import com.smtv.dashboard.mold.ingest.model.MoldUsagePoint;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldFile;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldRow;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses 'THEO DÕI TUỔI THỌ KHUÔN…xlsx' sheet 'UPDATE MOLD'. The sheet is a strict 2-row-pair layout
 * (220 data rows = 110 pairs, rows 8-227): the TOP row carries counts, the BOTTOM row carries ratios.
 * The 100%-reliable pair classifier is the column-O number_format — TOP '#,##0', BOTTOM '0%' on all
 * 110 pairs (openpyxl-verified). We anchor columns by the row-5/6 header LABELS (never fixed
 * coordinates), then walk r = headerData, headerData+2, … pairing (r, r+1). Per pair we read the
 * stable columns A..L from the TOP row, capture the BOTTOM-row drawing-code variant separately, and
 * (Task 3) extract the swap-tolerant CAV count/string and derive the status from ratio = O/K guarding
 * K in {0, null}. ONE row per mold pair — NOT unioned across drawing codes (multi-mold-per-drawing is
 * real; B-MOLD-2 owns the union). Only 'UPDATE MOLD' is parsed; the retired-archive sheet is deferred.
 */
@Component
public class MoldParser {

    private static final Logger log = LoggerFactory.getLogger(MoldParser.class);

    private static final String SHEET = "update mold";
    /** Substring (lowercased) khớp sheet hủy 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG'. */
    public static final String RETIRED_SHEET = "hủy";
    private static final int HEADER_SCAN_ROWS = 8;  // header is rows 5-7
    private static final String FMT_TOP = "#,##0";  // O number_format prefix on TOP rows
    private static final String FMT_BOTTOM = "0%";  // O number_format on BOTTOM rows
    private static final Pattern YEAR = Pattern.compile("(\\d{4})");
    private static final List<String> MONTHS = List.of(
        "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec");

    public ParsedMoldFile parse(byte[] xlsx) {
        return parse(xlsx, SHEET);
    }

    /** Parse the mold pair-layout from the sheet whose (lowercased) name contains {@code sheetNeedle}.
     *  Both 'UPDATE MOLD' (active) and 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG' (retired) share the layout. */
    public ParsedMoldFile parse(byte[] xlsx, String sheetNeedle) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = sheetContaining(wb, sheetNeedle);
            if (sheet == null) throw new IllegalStateException("No sheet matching '" + sheetNeedle + "'");
            List<String> warnings = new ArrayList<>();
            List<ParsedMoldRow> rows = parseSheet(sheet, warnings);
            return new ParsedMoldFile(rows, warnings);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse mold workbook", e);
        }
    }

    private List<ParsedMoldRow> parseSheet(Sheet sheet, List<String> warnings) {
        // The header spans TWO rows: row 5 (1-based) has NCC + "Tổng số pcs" (col O),
        // row 6 (1-based) has SHOTS / PCS / Tình trạng. Row 7 is a blank separator.
        // Data starts at row 8 (1-based) = POI index 7.
        // We anchor by finding the NCC row first (row-5 line), then the SHOTS row (row-6 line),
        // and fall back to fixed A=0 column indices when an anchor can't be resolved.
        // Search only within cols 0..15 (A..P) to avoid matching "shots" in the far-right summary columns
        // (row 4 also has 'Tổng số shots nhận' at col 80 which would falsely trigger a shots match).
        int nccRowIdx   = findRowContaining(sheet, "ncc",   0, 15);
        int shotsRowIdx = findRowContaining(sheet, "shots", 0, 15);
        if (nccRowIdx < 0 || shotsRowIdx < 0) {
            throw new IllegalStateException("Mold sheet: header rows not found (no NCC or SHOTS)");
        }
        Row headerNcc   = sheet.getRow(nccRowIdx);    // row 5 (1-based): STT, NCC, Mã bản vẽ, …, Tổng số pcs
        Row headerShots = sheet.getRow(shotsRowIdx);  // row 6 (1-based): SHOTS, PCS, Tình trạng
        // Columns A..L are positionally stable (A5:A7 .. O5:O7 single-column merges), but we anchor the
        // ones with searchable labels and fall back to fixed indices for the rest (header is bilingual).
        int cStt      = colOr(headerNcc,   "stt", 0);
        int cSupplier = colOr(headerNcc,   "ncc", 1);
        int cDrawing  = colOr(headerNcc,   "mã bản vẽ", 2);
        int cDesign   = colOr(headerNcc,   "số tk", 3);
        int cPart     = colOr(headerNcc,   "tên linh kiện", 4);
        int cModel    = colOr(headerNcc,   "model", 5);
        int cType     = colOr(headerNcc,   "loại linh kiện", 6);
        int cAsset    = colOr(headerNcc,   "số tài sản", 7);
        int cCav      = colOr(headerNcc,   "số cav", 8);
        int cShots    = colOr(headerShots, "shots", 9);
        int cPcs      = colOr(headerShots, "pcs", 10);
        int cStatus   = colOr(headerShots, "tình trạng", 11);
        int cReceived = colOr(headerNcc,   "tổng số pcs", 14); // col O (index 14)

        // Monthly usage grid: the columns AFTER 'Tổng số pcs' (col O) up to the summary tail ('Năng lực
        // còn lại'). Header-anchored so a newly appended FY block is picked up automatically.
        int cUsageStart = cReceived + 1;
        int cTail = HeaderAnchor.columnContaining(headerNcc, "năng lực còn lại");
        int cUsageEndExcl = cTail >= 0 ? cTail : headerShots.getLastCellNum();

        List<ParsedMoldRow> out = new ArrayList<>();
        // Data starts at row 8 (1-based) = POI index 7.
        // shotsRowIdx is the last header row (row 6, 0-based=5); data = shotsRowIdx + 2 (skip blank row 7).
        int firstData = shotsRowIdx + 2;
        for (int r = firstData; r <= sheet.getLastRowNum() - 1; r += 2) {
            Row top = sheet.getRow(r);
            Row bottom = sheet.getRow(r + 1);
            if (top == null) continue;
            // Stop at the first row whose A,B,C are all blank (no footer in this file, but be safe).
            if (strAt(top, cStt) == null && strAt(top, cSupplier) == null && strAt(top, cDrawing) == null) break;

            // Classifier guard: warn (never silently merge) if the O number_format pair is unexpected.
            String topFmt = numberFormat(top, cReceived);
            String botFmt = numberFormat(bottom, cReceived);
            if (topFmt != null && topFmt.startsWith(FMT_BOTTOM)) {
                warnings.add("Row " + (r + 1) + ": TOP O format is '0%' (expected counts) — pair misaligned");
            }
            if (botFmt != null && !botFmt.startsWith(FMT_BOTTOM) && !botFmt.startsWith(FMT_TOP)) {
                warnings.add("Row " + (r + 2) + ": BOTTOM O format '" + botFmt + "' unexpected");
            }

            String drawing = strAt(top, cDrawing);
            if (drawing == null) {
                warnings.add("Row " + (r + 1) + ": blank drawing code — pair skipped");
                continue;
            }
            String drawingAlt = strAt(bottom, cDrawing);
            if (drawingAlt != null && drawingAlt.equals(drawing)) drawingAlt = null;

            Long pcsCap = longAt(top, cPcs);
            Long received = longAt(top, cReceived);
            BigDecimal ratio = recomputeRatio(received, pcsCap);
            CavCell cav = cavOf(top, bottom, cCav);
            List<MoldUsagePoint> usagePoints =
                usagePoints(top, bottom, headerNcc, headerShots, cUsageStart, cUsageEndExcl);
            out.add(new ParsedMoldRow(
                intAt(top, cStt), strAt(top, cSupplier), drawing, drawingAlt, strAt(top, cDesign),
                strAt(top, cPart), strAt(top, cModel), strAt(top, cType), strAt(top, cAsset),
                cav.count(), cav.text(),
                longAt(top, cShots), pcsCap, received, ratio,
                statusTextOf(top, bottom, cStatus), deriveStatus(ratio, pcsCap), r, usagePoints));
        }
        return out;
    }

    /** Recompute ratio = received / pcsCap, guarding K in {0, null} (film/shim → null → UNTRACKED). */
    static BigDecimal recomputeRatio(Long received, Long pcsCap) {
        if (received == null || pcsCap == null || pcsCap == 0L) return null;
        return BigDecimal.valueOf(received).divide(BigDecimal.valueOf(pcsCap), 4, RoundingMode.HALF_UP);
    }

    /** Status from ratio: null ratio (uncomputable) → UNTRACKED; >=1.00 → EXPIRED; >0.60 → WARN; else OK.
     *  Thresholds from research §3 (OK <=60%, Cảnh báo >60%, Hết hạn >=100%). */
    static String deriveStatus(BigDecimal ratio, Long pcsCap) {
        if (ratio == null) return "UNTRACKED";
        if (ratio.compareTo(BigDecimal.ONE) >= 0) return "EXPIRED";
        if (ratio.compareTo(new BigDecimal("0.60")) > 0) return "WARN";
        return "OK";
    }

    /** Walk the monthly time grid (cols after 'Tổng số pcs', before the summary tail). The FY year is
     *  forward-filled from the row-5 block labels ('FY 2017', "FY '2024"); the month from the row-6 labels
     *  ('Jan'..'Dec', casing/abbrev tolerant). The lone FY2016 column carries a year but NO month → an
     *  ANNUAL point (periodMonth = null). TOP cell = delivered pcs, BOTTOM cell = cumulative ratio. A period
     *  with no delivery (TOP blank or zero) carries no information and yields no point — a forward-carried
     *  cumulative ratio in the BOTTOM row alone is not a usage event (the per-mold series is sparse). */
    private static List<MoldUsagePoint> usagePoints(Row top, Row bottom, Row fyRow, Row monthRow,
                                                    int startCol, int endColExcl) {
        List<MoldUsagePoint> pts = new ArrayList<>();
        Integer year = null;
        for (int c = startCol; c < endColExcl; c++) {
            Integer ownYear = yearOf(strAt(fyRow, c));
            if (ownYear != null) year = ownYear;          // forward-fill across the 12-col FY block
            if (year == null) continue;
            Integer month = monthOf(strAt(monthRow, c));
            Long pcs = longAt(top, c);
            BigDecimal cumRatio = ratioAt(bottom, c);
            if (pcs == null || pcs == 0L) continue; // no delivery this period → no info, not recorded
            if (month != null) {
                pts.add(new MoldUsagePoint(year, month, pcs, cumRatio));
            } else if (ownYear != null) {                  // FY2016 single annual column
                pts.add(new MoldUsagePoint(year, null, pcs, cumRatio));
            }
        }
        return pts;
    }

    /** First 4-digit run of a FY label → year, or null. */
    static Integer yearOf(String label) {
        if (label == null) return null;
        Matcher m = YEAR.matcher(label);
        return m.find() ? Integer.valueOf(m.group(1)) : null;
    }

    /** Month name → 1..12 by its first 3 chars (lowercased): handles 'Jan'/'jan'/'July'/'jul'. */
    static Integer monthOf(String label) {
        if (label == null) return null;
        String s = label.trim().toLowerCase(Locale.ROOT);
        if (s.length() < 3) return null;
        int idx = MONTHS.indexOf(s.substring(0, 3));
        return idx < 0 ? null : idx + 1;
    }

    /** Cumulative-ratio cell rounded to 4dp (fits NUMERIC(7,4); may exceed 1.0 — never clamped). */
    private static BigDecimal ratioAt(Row row, int col) {
        if (row == null || col < 0) return null;
        BigDecimal n = PoiCells.numeric(row.getCell(col));
        return n == null ? null : n.setScale(4, RoundingMode.HALF_UP);
    }

    /** L (status text) usually on TOP, occasionally on BOTTOM (R225) — prefer TOP, fall back. */
    private static String statusTextOf(Row top, Row bottom, int col) {
        String s = strAt(top, col);
        return s != null ? s : strAt(bottom, col);
    }

    /** Column I holds the cavity COUNT (int) on one row and the rand-CAV STRING on the other; in 2 pairs
     *  they are swapped (R144/R222). Take the first integer found in {top, bottom} as the count, and the
     *  first non-numeric string found in {bottom, top} as the rand-CAV text. Either may be absent
     *  (10 pairs have no usable CAV count; 'không khắc' = not engraved). */
    private static CavCell cavOf(Row top, Row bottom, int col) {
        Integer count = intAt(top, col);
        if (count == null) count = intAt(bottom, col);
        String text = nonNumericStr(bottom, col);
        if (text == null) text = nonNumericStr(top, col);
        return new CavCell(count, text);
    }

    /** String value of a cell ONLY if it is not a plain number (so an int count is not stored as text). */
    private static String nonNumericStr(Row row, int col) {
        if (row == null || col < 0) return null;
        Cell c = row.getCell(col);
        if (c == null) return null;
        if (PoiCells.numeric(c) != null) return null; // it's the int count, not the rand-CAV string
        return PoiCells.string(c);
    }

    private record CavCell(Integer count, String text) {}

    /** First row (0-based POI index) within the scan region where a cell in cols [minCol..maxCol]
     *  contains {@code needle} (via HeaderAnchor substring match), or -1. */
    private static int findRowContaining(Sheet sheet, String needle, int minCol, int maxCol) {
        int last = Math.min(HEADER_SCAN_ROWS - 1, sheet.getLastRowNum());
        for (int r = 0; r <= last; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = minCol; c <= Math.min(maxCol, row.getLastCellNum() - 1); c++) {
                String v = PoiCells.string(row.getCell(c));
                if (v != null) {
                    String norm = v.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
                    if (norm.contains(needle.toLowerCase(Locale.ROOT))) return r;
                }
            }
        }
        return -1;
    }

    private static int colOr(Row header, String needle, int fallback) {
        int c = HeaderAnchor.columnContaining(header, needle);
        return c >= 0 ? c : fallback;
    }

    static Sheet sheetContaining(Workbook wb, String needleLower) {
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            Sheet s = wb.getSheetAt(i);
            if (s.getSheetName().trim().toLowerCase(Locale.ROOT).contains(needleLower)) return s;
        }
        return null;
    }

    /** Number-format string of a cell (the pair classifier reads col O's format). */
    private static String numberFormat(Row row, int col) {
        if (row == null || col < 0) return null;
        Cell c = row.getCell(col);
        if (c == null || c.getCellStyle() == null) return null;
        return c.getCellStyle().getDataFormatString();
    }

    static String strAt(Row row, int col) {
        if (row == null || col < 0) return null;
        return PoiCells.string(row.getCell(col));
    }

    static Integer intAt(Row row, int col) {
        if (row == null || col < 0) return null;
        BigDecimal n = PoiCells.numeric(row.getCell(col));
        return n == null ? null : n.intValue();
    }

    static Long longAt(Row row, int col) {
        if (row == null || col < 0) return null;
        BigDecimal n = PoiCells.numeric(row.getCell(col));
        return n == null ? null : n.longValue();
    }
}

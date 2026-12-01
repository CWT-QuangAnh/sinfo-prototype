package com.smtv.dashboard.ph.ingest;

import com.smtv.dashboard.iqc.ingest.excel.HeaderAnchor;
import com.smtv.dashboard.ph.ingest.PhParseResult.ParsedPhFile;
import com.smtv.dashboard.ph.ingest.PhParseResult.ParsedPhRow;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.TreeMap;

@Component
public class PhParser {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String STP_SHEET = "NTSH";    // Trạm nước thải sinh hoạt
    private static final String WWTP_SHEET = "NTPM";   // Trạm nước thải phòng mài

    /** The factory generator writes "Thời gian" as TEXT ("03/09/2026 09:59:59"), not as a date-formatted
     *  numeric cell. Day-first is unambiguous: PH_20260903.xlsx carries "03/09/2026". Seconds optional. */
    private static final DateTimeFormatter TEXT_DATETIME = DateTimeFormatter.ofPattern("d/M/uuuu H:mm[:ss]");

    /** Max gap at which an NTSH and an NTPM reading count as the SAME sampling moment. The two stations
     *  log the same moment seconds apart (measured over the 2026-08..09 workbooks: 5210 of 5224 pairable
     *  readings fall within 60s), while consecutive readings INSIDE one station are ~5 min apart (median
     *  305s; only 5 of 6717 gaps are under 60s) — so this window cannot swallow a neighbouring sample.
     *  Matching additionally requires mutual nearest-neighbour, keeping the few tight gaps unambiguous. */
    private static final long MERGE_TOLERANCE_SECONDS = 60;

    public ParsedPhFile parse(byte[] xlsx) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet stpSheet  = findSheet(wb, STP_SHEET);
            Sheet wwtpSheet = findSheet(wb, WWTP_SHEET);
            if (stpSheet == null && wwtpSheet == null) {
                throw new IllegalStateException(
                    "PH workbook has neither '" + STP_SHEET + "' nor '" + WWTP_SHEET + "' sheet");
            }

            List<String> warnings = new ArrayList<>();
            Map<Instant, Double> stp  = readSheet(stpSheet,  STP_SHEET,  warnings);
            Map<Instant, Double> wwtp = readSheet(wwtpSheet, WWTP_SHEET, warnings);

            List<ParsedPhRow> rows = mergeByProximity(stp, wwtp);
            // Fail loud on a total miss: a workbook whose sheets anchor but yield nothing has drifted
            // from the expected row format. Returning 0 rows quietly would be recorded as a SUCCESS run
            // with no data written — exactly how the text-timestamp break stayed invisible.
            if (rows.isEmpty()) {
                throw new IllegalStateException("PH workbook has no readable reading row: " + warnings);
            }
            return new ParsedPhFile(rows, warnings);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse PH workbook", e);
        }
    }

    /** Merge the two systems into one row per sampling moment. An exact-instant union would split
     *  almost every reading in two, because the stations stamp the same moment seconds apart; so an
     *  NTSH and an NTPM reading are joined when they are each other's nearest neighbour AND no more
     *  than {@link #MERGE_TOLERANCE_SECONDS} apart. A reading with no such partner stays one-sided
     *  (the other system simply has no sample there). The joined row carries the EARLIER instant, so
     *  the timestamp is deterministic across re-ingest and keeps the series in order. */
    private List<ParsedPhRow> mergeByProximity(Map<Instant, Double> stp, Map<Instant, Double> wwtp) {
        List<Instant> ss = new ArrayList<>(stp.keySet());
        List<Instant> ws = new ArrayList<>(wwtp.keySet());
        Collections.sort(ss);
        Collections.sort(ws);

        NavigableMap<Instant, Double[]> merged = new TreeMap<>();
        int i = 0, j = 0;
        while (i < ss.size() && j < ws.size()) {
            Instant s = ss.get(i), w = ws.get(j);
            long gap = gapSeconds(s, w);
            if (gap > MERGE_TOLERANCE_SECONDS) {                          // too far apart to be one moment
                if (s.isBefore(w)) { put(merged, s, stp.get(s), null); i++; }
                else               { put(merged, w, null, wwtp.get(w)); j++; }
                continue;
            }
            if (i + 1 < ss.size() && gapSeconds(ss.get(i + 1), w) < gap) { // a later NTSH fits w better
                put(merged, s, stp.get(s), null);
                i++;
                continue;
            }
            if (j + 1 < ws.size() && gapSeconds(s, ws.get(j + 1)) < gap) { // a later NTPM fits s better
                put(merged, w, null, wwtp.get(w));
                j++;
                continue;
            }
            put(merged, s.isBefore(w) ? s : w, stp.get(s), wwtp.get(w));
            i++;
            j++;
        }
        while (i < ss.size()) { Instant t = ss.get(i++); put(merged, t, stp.get(t), null); }
        while (j < ws.size()) { Instant t = ws.get(j++); put(merged, t, null, wwtp.get(t)); }

        List<ParsedPhRow> rows = new ArrayList<>(merged.size());
        merged.forEach((t, v) -> rows.add(new ParsedPhRow(t, v[0], v[1])));
        return rows;
    }

    /** Write one side into the row at {@code t}, creating it if absent (never clobbers a set side). */
    private static void put(Map<Instant, Double[]> into, Instant t, Double stpValue, Double wwtpValue) {
        Double[] cur = into.computeIfAbsent(t, k -> new Double[2]);
        if (stpValue != null) cur[0] = stpValue;
        if (wwtpValue != null) cur[1] = wwtpValue;
    }

    private static long gapSeconds(Instant a, Instant b) {
        return Math.abs(Duration.between(a, b).getSeconds());
    }

    /** Read one system sheet into a time->value map. Null/headerless sheet -> warn + empty map. */
    private Map<Instant, Double> readSheet(Sheet sheet, String sheetName, List<String> warnings) {
        if (sheet == null) {
            warnings.add("Sheet '" + sheetName + "' not found — system skipped");
            return Map.of();
        }
        int headerRow = findHeaderRow(sheet);
        if (headerRow < 0) {
            warnings.add("Sheet '" + sheetName + "': header row (Thời gian / Giá trị pH) not found — system skipped");
            return Map.of();
        }
        Row header = sheet.getRow(headerRow);
        int cTime  = HeaderAnchor.columnContaining(header, "Thời gian");
        int cValue = HeaderAnchor.columnContaining(header, "Giá trị pH");

        Map<Instant, Double> out = new LinkedHashMap<>();
        for (int r = headerRow + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            Instant t = readAt(row.getCell(cTime));
            if (t == null) continue;                    // blank / footer legend row (no datetime)
            Double v = num(row.getCell(cValue));
            if (v == null) {                            // has a time but no numeric value
                warnings.add("Sheet '" + sheetName + "' row " + (r + 1) + ": pH not numeric — value omitted");
                continue;
            }
            out.put(t, v);
        }
        if (out.isEmpty()) {
            warnings.add("Sheet '" + sheetName + "': header found but no readable row "
                + "(check the 'Thời gian' cell format) — system skipped");
        }
        return out;
    }

    /** First sheet whose name equals {@code name} (trim/case-insensitive), or null. */
    private Sheet findSheet(Workbook wb, String name) {
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            Sheet s = wb.getSheetAt(i);
            if (s.getSheetName() != null && s.getSheetName().trim().equalsIgnoreCase(name)) return s;
        }
        return null;
    }

    /** First row (scan top 12) carrying both a "Thời gian" and a "Giá trị pH" header cell, or -1. */
    private int findHeaderRow(Sheet sheet) {
        int limit = Math.min(sheet.getLastRowNum(), 12);
        for (int r = 0; r <= limit; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            if (HeaderAnchor.columnContaining(row, "Thời gian") >= 0
                    && HeaderAnchor.columnContaining(row, "Giá trị pH") >= 0) return r;
        }
        return -1;
    }

    /** Numeric cell -> value; text cell -> comma-decimal parse; else null (validate-as-number).
     *  Stored value is rounded to at most 2 decimals (HALF_UP) — never truncated. */
    private Double num(Cell c) {
        if (c == null) return null;
        if (c.getCellType() == CellType.NUMERIC) return round2(c.getNumericCellValue());
        if (c.getCellType() == CellType.STRING) {
            String s = c.getStringCellValue().trim().replace(',', '.');
            if (s.isEmpty()) return null;
            try { return round2(Double.parseDouble(s)); } catch (NumberFormatException e) { return null; }
        }
        return null;
    }

    /** Round to at most 2 decimal places, half-up. */
    private static double round2(double v) {
        return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    /** Single datetime cell (date + time together) -> Instant in the factory zone; non-datetime -> null.
     *  Accepts both encodings seen in the wild: a date-formatted numeric cell (older workbooks, and the
     *  PH20260607 fixture) and a day-first text stamp (current generator). Unparseable text -> null, so
     *  footer legend rows sharing the time column are still skipped rather than failing the sheet. */
    private Instant readAt(Cell c) {
        if (c == null) return null;
        if (c.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(c)) {
            return c.getLocalDateTimeCellValue().atZone(ZONE).toInstant();
        }
        if (c.getCellType() == CellType.STRING) {
            String s = c.getStringCellValue().trim();
            if (s.isEmpty()) return null;
            try {
                return LocalDateTime.parse(s, TEXT_DATETIME).atZone(ZONE).toInstant();
            } catch (DateTimeParseException e) {
                return null;
            }
        }
        return null;
    }
}

package com.smtv.dashboard.claim.ingest;

import com.smtv.dashboard.claim.ingest.model.ParsedClaimFile;
import com.smtv.dashboard.claim.ingest.model.ParsedClaimRow;
import com.smtv.dashboard.iqc.ingest.excel.HeaderAnchor;
import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses 'Thông tin khách hàng và NCC.xlsx': sheet 'Khiếu nại khách hàng' (claims). KPI targets are
 * no longer parsed — the wall/detail "Mục tiêu" comes from QC settings (qc_target), not this sheet.
 * Sheets are discovered by NAME SUBSTRING (file name drifts between
 * customer docs — route by content, roadmap §5). The claim sheet holds exactly ONE table
 * (title R14 / header R15 / data R16+, openpyxl-verified): the 'THÔNG TIN CHẤT LƯỢNG' cell at I18
 * is a category value inside an empty PLACEHOLDER row, NOT a second sub-block title — so the data
 * gate is: a row is a record iff 'SỐ LẦN PHÁT SINH' is numeric (supersedes parser-mapping §15
 * split-by-title design, contradicted by the real file). Header located by anchor labels, never
 * fixed coordinates (Rule: never assume header position).
 */
@Component
public class ClaimParser {

    private static final Logger log = LoggerFactory.getLogger(ClaimParser.class);

    private static final int HEADER_SCAN_ROWS = 30;
    private static final Pattern RATE = Pattern.compile("^(\\d+)\\s*/\\s*([\\d,]+)$");
    private static final DateTimeFormatter BASIC = DateTimeFormatter.BASIC_ISO_DATE;       // yyyyMMdd
    // STRICT: 31/2/2025 must be rejected (warning), never smart-resolved to Feb 28 (uuuu patterns).
    private static final DateTimeFormatter SLASH =
        DateTimeFormatter.ofPattern("d/M/uuuu").withResolverStyle(ResolverStyle.STRICT);
    private static final DateTimeFormatter DOT =
        DateTimeFormatter.ofPattern("d.M.uuuu").withResolverStyle(ResolverStyle.STRICT);
    // A date-formatted cell decoding outside this range is drift (e.g. a yyyymmdd int someone
    // date-formatted → Excel serial → year ~57000), not data.
    private static final int MIN_PLAUSIBLE_YEAR = 2000;
    private static final int MAX_PLAUSIBLE_YEAR = 2100;

    /** sheet HẠNG MỤC (normalized lowercase) → canonical enum. */
    private static final Map<String, String> CATEGORY = Map.of(
        "claim", "CLAIM",
        "thông tin chất lượng", "QUALITY_INFO",
        "hợp tác điều tra", "COOPERATION");

    public ParsedClaimFile parse(byte[] xlsx) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet claimSheet = sheetContaining(wb, "khiếu nại");
            if (claimSheet == null) throw new IllegalStateException("No 'Khiếu nại' sheet found");
            List<String> warnings = new ArrayList<>();
            List<ParsedClaimRow> rows = parseClaims(claimSheet, warnings);
            return new ParsedClaimFile(rows, warnings);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse claim workbook", e);
        }
    }

    private List<ParsedClaimRow> parseClaims(Sheet sheet, List<String> warnings) {
        int headerIdx = findHeaderRow(sheet);
        if (headerIdx < 0) throw new IllegalStateException("Claim sheet: header row not found (no HẠNG MỤC)");
        Row header = sheet.getRow(headerIdx);
        int cStt      = HeaderAnchor.columnContaining(header, "stt");
        int cProd     = HeaderAnchor.columnContaining(header, "mã sản phẩm");
        int cCustPart = HeaderAnchor.columnContaining(header, "mã khách hàng");
        int cDefect   = HeaderAnchor.columnContaining(header, "tên lỗi");
        int cCustomer = exactColumn(header, "khách hàng", cCustPart); // 'KHÁCH HÀNG' ≠ 'MÃ KHÁCH HÀNG'
        int cDate     = HeaderAnchor.columnContaining(header, "ngày phát sinh");
        int cLot      = HeaderAnchor.columnContaining(header, "lotno");
        int cRate     = HeaderAnchor.columnContaining(header, "tỷ lệ");
        int cCat      = HeaderAnchor.columnContaining(header, "hạng mục");
        int cCount    = HeaderAnchor.columnContaining(header, "số lần");
        int cTotalM   = HeaderAnchor.columnContaining(header, "của tháng");
        int cTotalY   = HeaderAnchor.columnContaining(header, "của năm");
        // Monthly re-export drift guard: a renamed/dropped header silently nulls its field for every
        // row. Warn (no throw — best-effort convention, rows still parse) and surface per anchor.
        // cCat/cCount cannot be -1 here: findHeaderRow guarantees both on the header row.
        Map<String, Integer> anchors = new LinkedHashMap<>();
        anchors.put("stt", cStt);
        anchors.put("mã sản phẩm", cProd);
        anchors.put("mã khách hàng", cCustPart);
        anchors.put("tên lỗi", cDefect);
        anchors.put("khách hàng", cCustomer);
        anchors.put("ngày phát sinh", cDate);
        anchors.put("lotno", cLot);
        anchors.put("tỷ lệ", cRate);
        anchors.put("hạng mục", cCat);
        anchors.put("số lần", cCount);
        anchors.put("của tháng", cTotalM);
        anchors.put("của năm", cTotalY);
        List<String> missing = anchors.entrySet().stream()
            .filter(e -> e.getValue() < 0).map(Map.Entry::getKey).toList();
        if (!missing.isEmpty()) {
            log.warn("Claim sheet: missing header anchors {} — affected fields will be null", missing);
            for (String name : missing) {
                warnings.add("Claim sheet: missing header anchor '" + name + "' — affected fields will be null");
            }
        }

        List<ParsedClaimRow> out = new ArrayList<>();
        for (int r = headerIdx + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            Integer count = intAt(row, cCount);
            if (count == null) {
                // Placeholder rows (e.g. only HẠNG MỤC pre-typed) and blank bordered rows: skip, no error.
                String strayCat = strAt(row, cCat);
                if (strayCat != null) log.debug("Claim row {}: no count, category-only placeholder '{}' — skipped", r, strayCat);
                continue;
            }
            String rawCat = strAt(row, cCat);
            String category = rawCat == null ? null
                : CATEGORY.get(rawCat.trim().toLowerCase(Locale.ROOT));
            if (category == null) {
                log.warn("Claim row {}: unknown HẠNG MỤC '{}' — row skipped (fail-loud)", r, rawCat);
                warnings.add("row " + (r + 1) + ": unknown HẠNG MỤC '" + rawCat + "' — record dropped");
                continue;
            }
            String rateText = strAt(row, cRate);
            Long num = null, den = null;
            if (rateText != null) {
                Matcher m = RATE.matcher(rateText.trim());
                if (m.matches()) {
                    num = Long.parseLong(m.group(1));
                    den = Long.parseLong(m.group(2).replace(",", ""));
                } else {
                    log.warn("Claim row {}: unparseable TỶ LỆ '{}' — raw kept, num/den null", r, rateText);
                    warnings.add("row " + (r + 1) + ": unparseable TỶ LỆ '" + rateText + "' — num/den null");
                }
            }
            out.add(new ParsedClaimRow(
                intAt(row, cStt), category, strAt(row, cProd), strAt(row, cCustPart),
                strAt(row, cDefect), strAt(row, cCustomer), sniffDate(row, cDate, warnings),
                strAt(row, cLot), rateText, num, den, count,
                intAt(row, cTotalM), intAt(row, cTotalY), r));
        }
        return out;
    }

    /** Header = first row in the scan window containing both 'hạng mục' and 'số lần'. */
    private static int findHeaderRow(Sheet sheet) {
        int last = Math.min(HEADER_SCAN_ROWS - 1, sheet.getLastRowNum());
        for (int r = 0; r <= last; r++) {
            Row row = sheet.getRow(r);
            if (row != null
                && HeaderAnchor.columnContaining(row, "hạng mục") >= 0
                && HeaderAnchor.columnContaining(row, "số lần") >= 0) return r;
        }
        return -1;
    }

    /** 'KHÁCH HÀNG' is a SUBSTRING of 'MÃ KHÁCH HÀNG' — take the first matching column that is not
     *  the customer-part-code column. */
    private static int exactColumn(Row header, String needle, int excludeCol) {
        for (Cell c : header) {
            String v = PoiCells.string(c);
            if (v == null) continue;
            String norm = v.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
            if (norm.contains(needle) && c.getColumnIndex() != excludeCol) return c.getColumnIndex();
        }
        return -1;
    }

    /** Multi-format date sniffer (the workbook mixes yyyymmdd ints, real datetimes, and dd/mm/yyyy
     *  strings across sheets — U-08). Order: date-formatted cell → 8-digit int → known string formats.
     *  Every unparseable non-blank date warns into {@code warnings} (warning rows use Excel 1-based
     *  numbering, matching what a human sees in the workbook). */
    private static LocalDate sniffDate(Row row, int col, List<String> warnings) {
        if (col < 0) return null;
        Cell cell = row.getCell(col);
        if (cell == null) return null;
        int excelRow = row.getRowNum() + 1;
        LocalDate d = PoiCells.date(cell);
        if (d != null) {
            if (d.getYear() < MIN_PLAUSIBLE_YEAR || d.getYear() > MAX_PLAUSIBLE_YEAR) {
                log.warn("Claim row {}: date-formatted cell decodes to absurd year {} — null", excelRow, d.getYear());
                warnings.add("row " + excelRow + ": date-formatted cell decodes to absurd year "
                    + d.getYear() + " — date null");
                return null;
            }
            return d;
        }
        BigDecimal n = PoiCells.numeric(cell);
        if (n != null) {
            String s = n.toBigInteger().toString();
            if (s.length() == 8) {
                try { return LocalDate.parse(s, BASIC); }
                catch (Exception e) {
                    log.warn("Claim row {}: 8-digit date '{}' invalid — null", excelRow, s);
                    warnings.add("row " + excelRow + ": invalid yyyymmdd date '" + s + "' — date null");
                    return null;
                }
            }
            log.warn("Claim row {}: numeric date '{}' is not 8-digit yyyymmdd — null", excelRow, s);
            warnings.add("row " + excelRow + ": numeric date '" + s + "' is not 8-digit yyyymmdd — date null");
            return null;
        }
        String s = PoiCells.string(cell);
        if (s == null) return null;
        for (DateTimeFormatter f : new DateTimeFormatter[] {SLASH, DOT, BASIC}) {
            try { return LocalDate.parse(s.trim(), f); } catch (Exception ignored) { }
        }
        log.warn("Claim row {}: unparseable date '{}' — null", excelRow, s);
        warnings.add("row " + excelRow + ": unparseable date '" + s + "' — date null");
        return null;
    }

    static Sheet sheetContaining(Workbook wb, String needleLower) {
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            Sheet s = wb.getSheetAt(i);
            if (s.getSheetName().trim().toLowerCase(Locale.ROOT).contains(needleLower)) return s;
        }
        return null;
    }

    private static String strAt(Row row, int col) {
        if (col < 0) return null;
        return PoiCells.string(row.getCell(col));
    }

    private static Integer intAt(Row row, int col) {
        if (col < 0) return null;
        BigDecimal n = PoiCells.numeric(row.getCell(col));
        return n == null ? null : n.intValue();
    }
}

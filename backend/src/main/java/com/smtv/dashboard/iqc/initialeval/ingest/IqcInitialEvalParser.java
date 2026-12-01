package com.smtv.dashboard.iqc.initialeval.ingest;

import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedEvalCavity;
import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedEvalItem;
import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedInitialEval;
import org.apache.poi.ss.usermodel.*;

import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses the FORM sheet of a 新規部品検査成績書 (.xlsm) workbook.
 *
 * <p>Column mapping (0-based):
 * <ul>
 *   <li>Header: K5(10,4)=supplier, G7(6,6)=drawing, M7(6,12)=rev, G8(7,6)=partName,
 *       Q7(6,16)=date, R8(7,17)=verdict, G9(8,6)=classification, G10(9,6)=productionMethod,
 *       R19(18,17)=temp, S5(4,18)=inspector</li>
 *   <li>Table header: row where col D == "No" (~row 22, 0-based 21)</li>
 *   <li>Data: D=3(No, merged), E=4(spec), G=6(tolerance), H=7(tool), I=8(label),
 *       J/K/M/O/Q=9/10/12/14/16(samples), S=18(verdict)</li>
 * </ul>
 */
@Component
public class IqcInitialEvalParser {

    /** 0-based column indices for the 5 measurement samples (J, K, M, O, Q). */
    private static final int[] SAMPLE_COLS = {9, 10, 12, 14, 16};

    /** Extracts cavity number from label like "#45A" → 45. */
    private static final Pattern CAVITY_NO_PATTERN = Pattern.compile("\\d+");

    /** Parses a Japanese date string e.g. "   2026   年  02   月  27  日" or "2026/02/27". */
    private static final Pattern DATE_PATTERN = Pattern.compile("(\\d{4})\\D+(\\d{1,2})\\D+(\\d{1,2})");

    public ParsedInitialEval parse(byte[] bytes) {
        try (Workbook wb = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
            Sheet form = wb.getSheet("FORM");
            if (form == null) throw new IllegalArgumentException("FORM sheet missing");
            return parseForm(form);
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse initial-eval workbook", e);
        }
    }

    private ParsedInitialEval parseForm(Sheet s) {
        // Header fields — coordinates confirmed against H09A18000004_OK.xlsm cell dump.
        String supplier   = str(cell(s, 4, 10));   // K5
        String drawing    = str(cell(s, 6, 6));    // G7
        String rev        = str(cell(s, 6, 12));   // M7
        String partName   = str(cell(s, 7, 6));    // G8
        String overall    = str(cell(s, 7, 17));   // R8 (formula → cached "OK"/"NG")
        String classif    = str(cell(s, 8, 6));    // G9
        String prodMethod = str(cell(s, 9, 6));    // G10
        // Q7 stores "   2026   年  02   月  27  日" (string with spaces); parseDate handles this.
        // If a future file stores a numeric serial date, the numeric branch in dateCell() handles it.
        LocalDate date    = dateCell(cell(s, 6, 16));  // Q7
        String temp       = str(cell(s, 18, 17));  // R19
        String inspector  = str(cell(s, 4, 18));   // S5

        int headerRow = findTableHeaderRow(s);     // row whose col D == "No" (row 22, 0-based 21)

        // Carry-forward state for merged-cell groups (No, spec, tolerance appear only on the first row).
        Integer curNo = null;
        String curSpec = null, curTol = null, curTool = null;
        String curSpecU = null, curSpecL = null, curLimU = null, curLimL = null;

        Map<Integer, ParsedEvalItem> itemByNo    = new LinkedHashMap<>();
        Map<Integer, List<ParsedEvalCavity>> cavByNo = new LinkedHashMap<>();

        for (int r = headerRow + 1; r <= s.getLastRowNum(); r++) {
            Row row = s.getRow(r);
            if (row == null) continue;

            // End-of-table: cavity label (col I) is blank once data has started.
            // Before the first data row (e.g. the sub-header row 23) col I is also blank — skip those.
            String label = str(cell(row, 8));  // I: #45A
            if (label == null || label.isBlank()) {
                if (curNo != null) break;  // we've seen data and hit end
                continue;                 // still in header/sub-header area
            }

            Integer no = intOrNull(cell(row, 3));  // D: No (only on first row of merged group)
            if (no != null) {
                curNo    = no;
                curSpec  = str(cell(row, 4));    // E: spec nominal
                curTol   = str(cell(row, 6));    // G: tolerance raw
                curTool  = str(cell(row, 7));    // H: tool (first occurrence for this group)
                curSpecU = str(cell(row, 22));   // W: DUNG SAI TRÊN
                curSpecL = str(cell(row, 23));   // X: DUNG SAI DƯỚI
                curLimU  = str(cell(row, 24));   // Y: GIỚI HẠN TRÊN
                curLimL  = str(cell(row, 25));   // Z: GIỚI HẠN DƯỚI
            }
            if (curNo == null) continue;

            // Extract cavity number from label string (e.g. "#45A" → 45); avoids formula-cell parsing.
            Integer cavNo = extractCavityNo(label);

            // 5 samples; null for cells with formula results that resolve to blank (missing CMM data).
            List<BigDecimal> samples = new ArrayList<>(5);
            for (int col : SAMPLE_COLS) samples.add(decimalOrNull(cell(row, col)));

            // Guard: only emit a cavity for actual measurement rows.
            // A row qualifies if it has at least one non-null sample value, a non-null cavity number
            // (col C), or a label starting with "#". Footer/signature/totals rows that happen to have
            // text in col I satisfy none of these and are silently skipped.
            boolean isMeasurementRow = cavNo != null
                    || label.startsWith("#")
                    || samples.stream().anyMatch(java.util.Objects::nonNull);
            if (!isMeasurementRow) continue;

            // Verdict from col S (formula cell; POI reads the cached result "○"/"△"/"X").
            String verdict = str(cell(row, 18));   // S

            cavByNo.computeIfAbsent(curNo, k -> new ArrayList<>())
                    .add(new ParsedEvalCavity(label, cavNo, Collections.unmodifiableList(samples), verdict));

            // Create stub item on first cavity encountered for this No; tool from that first row.
            // Capture as effectively-final locals for the lambda (curSpec etc. are non-final).
            final int snappedNo     = curNo;
            final String snappedSpec = curSpec, snappedTol = curTol, snappedTool = curTool;
            final String snappedSU  = curSpecU, snappedSL = curSpecL;
            final String snappedLU  = curLimU,  snappedLL = curLimL;
            itemByNo.computeIfAbsent(snappedNo, k -> new ParsedEvalItem(
                    k, snappedSpec, snappedTol, snappedTool,
                    snappedSU, snappedSL, snappedLU, snappedLL, null));
        }

        // Assemble final items with their cavity lists.
        List<ParsedEvalItem> items = new ArrayList<>();
        for (Map.Entry<Integer, ParsedEvalItem> e : itemByNo.entrySet()) {
            ParsedEvalItem stub = e.getValue();
            items.add(new ParsedEvalItem(
                    stub.no(), stub.specNominal(), stub.toleranceRaw(), stub.tool(),
                    stub.specUpper(), stub.specLower(), stub.limitUpper(), stub.limitLower(),
                    Collections.unmodifiableList(cavByNo.getOrDefault(e.getKey(), List.of()))));
        }

        return new ParsedInitialEval(supplier, drawing, partName, rev, date, overall,
                classif, prodMethod, temp, inspector,
                // TODO: locate approver cell in FORM sheet — not yet mapped
                null,
                Collections.unmodifiableList(items));
    }

    private static int findTableHeaderRow(Sheet s) {
        for (int r = 0; r <= s.getLastRowNum(); r++) {
            Row row = s.getRow(r);
            if (row != null && "No".equalsIgnoreCase(str(cell(row, 3)))) return r;
        }
        throw new IllegalArgumentException("Table header row ('No' in col D) not found");
    }

    // --- cell coordinate helpers ---

    private static Cell cell(Sheet s, int r, int c) {
        Row row = s.getRow(r);
        return row == null ? null : row.getCell(c);
    }

    private static Cell cell(Row row, int c) {
        return row == null ? null : row.getCell(c);
    }

    // --- value readers (null-safe, formula-tolerant) ---

    /** Trimmed string from any cell type; null for blank/missing. */
    private static String str(Cell c) {
        if (c == null) return null;
        return switch (c.getCellType()) {
            case STRING  -> blankToNull(c.getStringCellValue().trim());
            case NUMERIC -> trimNumber(c.getNumericCellValue());
            case BOOLEAN -> String.valueOf(c.getBooleanCellValue());
            case FORMULA -> formulaStr(c);
            default      -> null;
        };
    }

    /** Reads a date cell: numeric-serial (date-formatted) first, then text-pattern fallback. */
    private static LocalDate dateCell(Cell c) {
        if (c == null) return null;
        if (c.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(c)) {
            return c.getLocalDateTimeCellValue().toLocalDate();
        }
        // Text date, e.g. "   2026   年  02   月  27  日" or formula string.
        String raw = str(c);
        if (raw == null) return null;
        Matcher m = DATE_PATTERN.matcher(raw);
        if (!m.find()) return null;
        return LocalDate.of(Integer.parseInt(m.group(1)),
                Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
    }

    /** Integer from a NUMERIC or parseable-STRING cell; null otherwise. */
    private static Integer intOrNull(Cell c) {
        if (c == null) return null;
        try {
            if (c.getCellType() == CellType.NUMERIC) return (int) c.getNumericCellValue();
            String v = str(c);
            return (v == null || v.isBlank()) ? null : (int) Double.parseDouble(v);
        } catch (Exception e) {
            return null;
        }
    }

    /** BigDecimal from a NUMERIC or parseable-STRING/FORMULA cell; null otherwise. */
    private static BigDecimal decimalOrNull(Cell c) {
        if (c == null) return null;
        try {
            if (c.getCellType() == CellType.NUMERIC) return BigDecimal.valueOf(c.getNumericCellValue());
            if (c.getCellType() == CellType.FORMULA
                    && c.getCachedFormulaResultType() == CellType.NUMERIC) {
                return BigDecimal.valueOf(c.getNumericCellValue());
            }
            String v = str(c);
            return (v == null || v.isBlank()) ? null : new BigDecimal(v.trim());
        } catch (Exception e) {
            return null;
        }
    }

    private static String formulaStr(Cell c) {
        try {
            return switch (c.getCachedFormulaResultType()) {
                case STRING  -> blankToNull(c.getStringCellValue().trim());
                case NUMERIC -> trimNumber(c.getNumericCellValue());
                default      -> null;
            };
        } catch (Exception e) {
            return null;
        }
    }

    private static String trimNumber(double d) {
        if (d == Math.rint(d) && !Double.isInfinite(d)) return String.valueOf((long) d);
        return BigDecimal.valueOf(d).stripTrailingZeros().toPlainString();
    }

    private static String blankToNull(String s) {
        return (s == null || s.isEmpty()) ? null : s;
    }

    /** Extracts the leading integer from a cavity label like "#45A" → 45. */
    private static Integer extractCavityNo(String label) {
        if (label == null) return null;
        Matcher m = CAVITY_NO_PATTERN.matcher(label);
        return m.find() ? Integer.parseInt(m.group()) : null;
    }
}

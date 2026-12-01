package com.smtv.dashboard.iqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.IqcDateParser;
import com.smtv.dashboard.iqc.ingest.excel.IqcDistinctionReader;
import com.smtv.dashboard.iqc.ingest.excel.IqcFinalVerdictReader;
import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import com.smtv.dashboard.iqc.ingest.model.MeasurementMode;
import com.smtv.dashboard.iqc.ingest.model.ParsedDefect;
import com.smtv.dashboard.iqc.ingest.model.ParsedDimension;
import com.smtv.dashboard.iqc.ingest.model.ParsedMeasurement;
import com.smtv.dashboard.iqc.ingest.model.ParsedMeasurementFile;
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
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses the "受入检查报告书VN" report sheet(s). Deviation D-IQC-2: reads RAW per-sample values
 * (rows 30–49) — never the #NAME?-cached OUTPUT stats — so SPC/Cpk can be recomputed downstream.
 * See plan for full layout + the two file modes (CAV vs LOTNO).
 *
 * <p>Ground-truth deviation from plan: nominal cells (row 26) are STRING type in the real fixtures,
 * not NUMERIC. PoiCells.numeric() returns null for them, so nominal is parsed via
 * PoiCells.string() then new BigDecimal(). Position code (row 25) is used as the non-null gate
 * for a valid dimension slot — it is reliably NUMERIC in all observed fixtures.
 */
@Component
public class IqcMeasurementParser {

    private static final Logger log = LoggerFactory.getLogger(IqcMeasurementParser.class);

    // 0-based POI row indices — confirmed against real fixtures
    private static final int ROW_POS     = 24; // Excel row 25: position/dimension code
    private static final int ROW_NOM     = 25; // Excel row 26: nominal value (STRING in fixtures)
    private static final int ROW_TOL     = 26; // Excel row 27: tolerance string
    private static final int ROW_NAME    = 27; // Excel row 28: dimension name
    private static final int ROW_INSTR   = 28; // Excel row 29: instrument
    private static final int ROW_VERDICT = 56; // Excel row 57: ○/△/× verdict

    private static final int FIRST_VALUE_ROW = 29; // Excel row 30 — first sample row
    private static final int LAST_VALUE_ROW  = 48; // Excel row 49 — last sample row

    private static final int STRIDE_START = 6; // column G (idx 6)
    private static final int STRIDE       = 6; // every 6 columns: G, M, S, Y, AE, AK, AQ, AW...

    private static final int COL_LABEL = 0; // col A: group label (cavity "#NN" or lot number)
    private static final int COL_SEQ   = 3; // col D: sample sequence number

    // Continuation sheets ("受入检查报告书VN-2 (n)") use a DIFFERENT, compact physical layout:
    // header band rows 7–11, samples from row 12, positions in ADJACENT columns C.. (idx 2),
    // group label in col A (idx 0), sequence in col B (idx 1), per-position verdict on the
    // "Đánh giá" row below the data (located dynamically). Confirmed against the real workbooks.
    private static final int CONT_ROW_POS   = 6;  // Excel row 7:  "Vị trí" position codes
    private static final int CONT_ROW_NOM   = 7;  // Excel row 8:  "Kích thước" nominal
    private static final int CONT_ROW_TOL   = 8;  // Excel row 9:  "Dung sai" tolerance
    private static final int CONT_ROW_NAME  = 9;  // Excel row 10: "Mục" name
    private static final int CONT_ROW_INSTR = 10; // Excel row 11: "Dụng cụ đo" instrument
    private static final int CONT_FIRST_VALUE_ROW = 11; // Excel row 12: first sample
    private static final int CONT_LAST_VALUE_ROW  = 120; // hard cap; real end is the first seq-less row
    private static final int CONT_COL_LABEL   = 0; // col A
    private static final int CONT_COL_SEQ     = 1; // col B
    private static final int CONT_FIRST_VAL_COL = 2; // col C — positions are contiguous from here

    // Embedded defect-summary table ("Hiện Tượng / Mã lỗi"): header at row idx 7, data rows 8..14,
    // bounded above by the "LOT NO." block at row idx 15. Authored by the inspector (authoritative).
    private static final int DEFECT_FIRST_ROW = 8;
    private static final int DEFECT_LAST_ROW  = 14;
    private static final int DEF_COL_SPEC  = 0;   // Kích Thước, e.g. "2.73 ±0.03"
    private static final int DEF_COL_POS   = 8;   // Vị Trí Bản Vẽ
    private static final int DEF_COL_PHEN  = 17;  // Hiện Tượng (often blank)
    private static final int DEF_COL_CODE  = 40;  // Mã lỗi (201/202)
    private static final int DEF_COL_SCOPE = 46;  // Phạm vi (often blank)
    private static final int DEF_COL_COUNT = 50;  // Số vụ

    // CAV-mode label pattern: must start with '#' followed by digits
    private static final Pattern CAVITY_PATTERN = Pattern.compile("#(\\d+)");


    public ParsedMeasurementFile parse(byte[] xlsm) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsm))) {
            List<Sheet> pages = vnPages(wb);
            if (pages.isEmpty()) throw new IllegalStateException("No 受入检查报告書VN sheet found");
            Sheet main = pages.get(0);

            String supplier = PoiCells.string(cell(main, 2, 7));   // H3
            String drawing  = PoiCells.string(cell(main, 3, 7));   // H4
            String rev      = PoiCells.string(cell(main, 3, 22));  // W4
            String reportNo = PoiCells.string(cell(main, 0, 45));  // AT1
            // H7 — null when blank/unparseable; the ingestion service then derives it from the path.
            LocalDate date  = IqcDateParser.parse(PoiCells.string(cell(main, 6, 7))).orElse(null);
            List<String> lots = parseLots(PoiCells.string(cell(main, 15, 6))); // G16

            String partName  = trimToNull(PoiCells.string(cell(main, 3, 36)));   // AK4
            Long lotQuantity = longOrNull(PoiCells.numeric(cell(main, 2, 47)));   // AV3
            Integer sampleQty = intOrNull(PoiCells.numeric(cell(main, 6, 49)));   // AX7
            String aql        = aqlOf(cell(main, 6, 21));                         // V7 (numeric or text)
            String level      = trimToNull(PoiCells.string(cell(main, 6, 29)));   // AD7
            String adjust     = trimToNull(PoiCells.string(cell(main, 6, 37)));   // AL7 (often blank)
            String roomTemp   = normalizeWs(PoiCells.string(cell(main, 22, 8)));  // I23
            String rohs       = trimToNull(PoiCells.string(cell(main, 22, 26)));  // AA23 (often blank)
            String inspector  = normalizeWs(PoiCells.string(cell(main, 17, 48))); // AW18
            String approver   = normalizeWs(PoiCells.string(cell(main, 17, 36))); // AK18
            String confirmer  = normalizeWs(PoiCells.string(cell(main, 17, 42))); // AQ18

            // Inspector's authoritative final verdict — the "Đánh giá cuối cùng" OK/NG checkbox (A18).
            // Located by label (header-anchored, drift-tolerant) and read from the workbook's form
            // controls; null when absent so the upserter falls back to the computed status.
            String finalVerdict = IqcFinalVerdictReader
                .read(xlsm, main.getSheetName(), findFinalVerdictLabelRow(main))
                .orElse(null);

            // "Phân biệt" inspection-severity classification — a row-5 form-control checkbox group.
            // Located by label (drift-tolerant) and read from the workbook's form controls; null when
            // none is ticked.
            String distinction = IqcDistinctionReader
                .read(xlsm, main.getSheetName(), findDistinctionLabelRow(main))
                .orElse(null);

            MeasurementMode mode = detectMode(pages);

            List<ParsedDimension> dims = new ArrayList<>();
            List<ParsedMeasurement> meas = new ArrayList<>();
            Map<String, Integer> pageByPosSet = new LinkedHashMap<>();
            Set<String> dimSeen = new HashSet<>();   // "page code"
            Set<String> measSeen = new HashSet<>();  // "page code cav seq"
            int dupSamples = 0;
            int unparsedSheets = 0;

            for (int i = 0; i < pages.size(); i++) {
                Sheet s = pages.get(i);
                boolean isMain = (i == 0);
                List<ParsedDimension> sheetDims = isMain ? readDimensions(s) : readContDimensions(s);
                if (sheetDims.isEmpty()) {
                    if (!isMain) unparsedSheets++;
                    continue;
                }
                String posSet = sheetDims.stream().map(ParsedDimension::code).distinct().sorted()
                    .reduce((a, b) -> a + "," + b).orElse("");
                int page = pageByPosSet.computeIfAbsent(posSet, k -> pageByPosSet.size() + 1);

                for (ParsedDimension d : sheetDims) {
                    if (dimSeen.add(page + " " + d.code())) dims.add(d.withPage(page));
                    // else: position already emitted on this page (dup code, or main+continuation
                    // sharing the same code) — keep the first; metadata is identical.
                }
                List<ParsedMeasurement> sheetMeas = isMain ? readValues(s, sheetDims, mode)
                                                           : readContValues(s, sheetDims, mode);
                for (ParsedMeasurement m : sheetMeas) {
                    String key = page + " " + m.dimensionCode() + " " + m.cavityNo() + " " + m.measureSeq();
                    if (measSeen.add(key)) meas.add(m); else dupSamples++;
                }
            }
            if (dupSamples > 0)
                log.warn("IQC: dropped {} duplicate sample(s) (repeated position column on a page) reportNo={}",
                    dupSamples, reportNo);
            if (unparsedSheets > 0)
                log.warn("IQC: {} VN continuation sheet(s) yielded no dimensions (unexpected layout) reportNo={}",
                    unparsedSheets, reportNo);

            // Defects live only on the main sheet's embedded table; tag each with the page of its
            // position so the Log tab can show a "Trang" column (G11). Default to page 1 if unmatched.
            Map<String, Integer> codeToPage = new LinkedHashMap<>();
            for (ParsedDimension d : dims) codeToPage.putIfAbsent(d.code(), d.page());
            List<ParsedDefect> defects = readDefects(main).stream()
                .map(d -> d.withSheetPage(codeToPage.getOrDefault(trimToNull(d.position()), 1)))
                .toList();

            return new ParsedMeasurementFile(supplier, drawing, rev, reportNo, date, lots, mode, dims, meas,
                partName, lotQuantity, sampleQty, aql, level, adjust, roomTemp, rohs,
                inspector, approver, confirmer, defects, unparsedSheets, finalVerdict, distinction);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse IQC measurement file", e);
        }
    }

    /** Returns all sheets whose name contains "VN". */
    private List<Sheet> vnPages(Workbook wb) {
        List<Sheet> out = new ArrayList<>();
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            if (wb.getSheetName(i).contains("VN")) out.add(wb.getSheetAt(i));
        }
        return out;
    }

    /**
     * Reads the dimension definitions from the stride block.
     *
     * <p>Gate: a slot is valid only if its position-code cell (row 25, the position code) is
     * non-null. Nominal cells (row 26) are STRING in real fixtures, so they are read via
     * PoiCells.string() and parsed as BigDecimal — null is tolerated (dimension still included
     * with null nominal so the code/verdict are preserved).
     */
    private List<ParsedDimension> readDimensions(Sheet s) {
        List<ParsedDimension> out = new ArrayList<>();
        Row posRow = s.getRow(ROW_POS);
        if (posRow == null) return out;
        int lastCol = posRow.getLastCellNum();
        int verdictRow = findVerdictRow(s); // located by label — tolerates templates that shift row 57
        for (int c = STRIDE_START; c <= lastCol; c += STRIDE) {
            String code = PoiCells.string(cell(s, ROW_POS, c));
            if (code == null) continue; // empty stride slot — no position code means no dimension

            String nominalRaw = PoiCells.string(cell(s, ROW_NOM, c));
            out.add(new ParsedDimension(
                code,
                c,
                parseNominal(nominalRaw),
                nominalRaw,
                PoiCells.string(cell(s, ROW_TOL, c)),
                PoiCells.string(cell(s, ROW_NAME, c)),
                PoiCells.string(cell(s, ROW_INSTR, c)),
                PoiCells.string(cell(s, verdictRow, c)),
                0 // page assigned after position-set grouping
            ));
        }
        return out;
    }

    /**
     * Reads dimension definitions from a continuation sheet's compact layout: position codes on
     * {@link #CONT_ROW_POS} in contiguous columns from {@link #CONT_FIRST_VAL_COL}, with nominal /
     * tolerance / name / instrument on the rows beneath, and the per-position verdict on the
     * dynamically-located "Đánh giá" row. The position strip ends at the first blank position cell.
     */
    private List<ParsedDimension> readContDimensions(Sheet s) {
        List<ParsedDimension> out = new ArrayList<>();
        if (s.getRow(CONT_ROW_POS) == null) return out;
        int verdictRow = findContVerdictRow(s);
        for (int c = CONT_FIRST_VAL_COL; ; c++) {
            String code = PoiCells.string(cell(s, CONT_ROW_POS, c));
            if (code == null) break; // positions are contiguous — first gap ends the strip
            String nominalRaw = PoiCells.string(cell(s, CONT_ROW_NOM, c));
            String verdict = verdictRow < 0 ? null : PoiCells.string(cell(s, verdictRow, c));
            out.add(new ParsedDimension(
                code,
                c,
                parseNominal(nominalRaw),
                nominalRaw,
                PoiCells.string(cell(s, CONT_ROW_TOL, c)),
                PoiCells.string(cell(s, CONT_ROW_NAME, c)),
                PoiCells.string(cell(s, CONT_ROW_INSTR, c)),
                verdict,
                0 // page assigned after position-set grouping
            ));
        }
        return out;
    }

    /** Locates the "Đánh giá" verdict row in a continuation sheet by scanning col A below the data. */
    private int findContVerdictRow(Sheet s) {
        for (int r = CONT_FIRST_VALUE_ROW; r <= CONT_LAST_VALUE_ROW; r++) {
            String label = normalizeWs(PoiCells.string(cell(s, r, CONT_COL_LABEL)));
            if (label != null && label.toLowerCase().startsWith("đánh gi")) return r;
        }
        return -1;
    }

    /**
     * Reads sample values from a continuation sheet. Rows iterate from {@link #CONT_FIRST_VALUE_ROW}
     * until the first row without a numeric sequence (col B) — that boundary is the summary band.
     * Col-A group labels (cavity "#NN" or lot number) carry forward; each dimension's value sits in
     * its own column. Non-numeric cells are preserved as value_text (DEV-4).
     */
    private List<ParsedMeasurement> readContValues(Sheet s, List<ParsedDimension> dims, MeasurementMode mode) {
        List<ParsedMeasurement> out = new ArrayList<>();
        int cavity = 0;
        String lotNo = null;
        for (int r = CONT_FIRST_VALUE_ROW; r <= CONT_LAST_VALUE_ROW; r++) {
            Integer seq = intOrNull(PoiCells.numeric(cell(s, r, CONT_COL_SEQ)));
            if (seq == null) break; // summary band — no sequence number
            String label = PoiCells.string(cell(s, r, CONT_COL_LABEL));
            if (label != null && !label.trim().isEmpty()) {
                if (mode == MeasurementMode.CAV) {
                    Matcher m = CAVITY_PATTERN.matcher(label);
                    if (m.find()) cavity = Integer.parseInt(m.group(1));
                } else {
                    lotNo = label.trim();
                }
            }
            for (ParsedDimension d : dims) {
                BigDecimal val = PoiCells.sampleNumeric(cell(s, r, d.column()));
                if (val != null) {
                    out.add(ParsedMeasurement.numeric(d.code(), cavity, lotNo, seq, val));
                } else {
                    String text = PoiCells.sampleText(cell(s, r, d.column()));
                    if (text != null && !text.trim().isEmpty()) {
                        out.add(ParsedMeasurement.text(d.code(), cavity, lotNo, seq, text.trim()));
                    }
                }
            }
        }
        return out;
    }

    /**
     * Reads the authoritative embedded defect-summary table (rows 8–14). A row is a defect iff it
     * carries at least a position, code, or spec; the first fully-blank row ends the table. The blanks
     * (phenomenon, scope) stay null — this is the inspector's log, never derived (Rule 12).
     */
    private List<ParsedDefect> readDefects(Sheet s) {
        List<ParsedDefect> out = new ArrayList<>();
        int ordinal = 0;
        for (int r = DEFECT_FIRST_ROW; r <= DEFECT_LAST_ROW; r++) {
            String spec = trimToNull(PoiCells.string(cell(s, r, DEF_COL_SPEC)));
            String pos  = trimToNull(PoiCells.string(cell(s, r, DEF_COL_POS)));
            Integer code = intOrNull(PoiCells.numeric(cell(s, r, DEF_COL_CODE)));
            if (pos == null && code == null && spec == null) break; // blank row → end of table
            String phenomenon = normalizeWs(PoiCells.string(cell(s, r, DEF_COL_PHEN)));
            String scope = trimToNull(PoiCells.string(cell(s, r, DEF_COL_SCOPE)));
            Integer count = intOrNull(PoiCells.numeric(cell(s, r, DEF_COL_COUNT)));
            out.add(new ParsedDefect(ordinal++, pos, spec, phenomenon, code, scope, count, 1));
        }
        return out;
    }

    /**
     * Detects CAV vs LOTNO mode by scanning col-A labels in the value rows.
     * CAV iff any label starts with '#'; otherwise LOTNO.
     */
    private MeasurementMode detectMode(List<Sheet> pages) {
        for (Sheet s : pages) {
            for (int r = FIRST_VALUE_ROW; r <= LAST_VALUE_ROW; r++) {
                String lbl = PoiCells.string(cell(s, r, COL_LABEL));
                if (lbl != null && lbl.trim().startsWith("#")) return MeasurementMode.CAV;
            }
        }
        return MeasurementMode.LOTNO;
    }

    /**
     * Reads all measured sample values from the value rows for the given dimensions.
     *
     * <p>Col-A group labels are carried forward downward (last-seen wins). In CAV mode the label
     * is a "#NN" cavity marker; in LOTNO mode it is the lot number string. Non-numeric cells
     * (text range like "0.46/0.48") are preserved as value_text (DEV-4); only truly blank cells
     * are skipped.
     */
    private List<ParsedMeasurement> readValues(Sheet s, List<ParsedDimension> dims, MeasurementMode mode) {
        List<ParsedMeasurement> out = new ArrayList<>();
        for (ParsedDimension d : dims) {
            int cavity = 0;
            String lotNo = null;
            for (int r = FIRST_VALUE_ROW; r <= LAST_VALUE_ROW; r++) {
                String label = PoiCells.string(cell(s, r, COL_LABEL));
                if (label != null && !label.trim().isEmpty()) {
                    if (mode == MeasurementMode.CAV) {
                        Matcher m = CAVITY_PATTERN.matcher(label);
                        if (m.find()) cavity = Integer.parseInt(m.group(1));
                    } else {
                        lotNo = label.trim();
                    }
                }
                BigDecimal val = PoiCells.sampleNumeric(cell(s, r, d.column()));
                Integer seq = intOrNull(PoiCells.numeric(cell(s, r, COL_SEQ)));
                int measureSeq = seq != null ? seq : (r - FIRST_VALUE_ROW + 1);
                if (val != null) {
                    out.add(ParsedMeasurement.numeric(d.code(), cavity, lotNo, measureSeq, val));
                } else {
                    String text = PoiCells.sampleText(cell(s, r, d.column()));
                    if (text != null && !text.trim().isEmpty()) {
                        out.add(ParsedMeasurement.text(d.code(), cavity, lotNo, measureSeq, text.trim()));
                    }
                    // truly blank cell → skip
                }
            }
        }
        return out;
    }

    private static Cell cell(Sheet s, int r, int c) {
        Row row = s.getRow(r);
        return row == null ? null : row.getCell(c);
    }

    private static Integer intOrNull(BigDecimal b) {
        return b == null ? null : b.intValue();
    }

    private static Long longOrNull(BigDecimal b) {
        return b == null ? null : b.longValue();
    }

    private static String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    /** Collapse newlines/runs of whitespace to single spaces (merged header cells carry "HOA\nHẰNG\nLÊ"). */
    private static String normalizeWs(String s) {
        if (s == null) return null;
        String t = s.replaceAll("\\s+", " ").trim();
        return t.isEmpty() ? null : t;
    }

    /** AQL cell is numeric (0.01) in fixtures but may be text ("1%") elsewhere. */
    private static String aqlOf(Cell c) {
        BigDecimal n = PoiCells.numeric(c);
        if (n != null) return n.stripTrailingZeros().toPlainString();
        return trimToNull(PoiCells.string(c));
    }

    /**
     * Parses nominal from the string representation. Returns null if blank or unparseable
     * (e.g. "MAX", non-numeric tolerance shorthand). Tolerates both "2.73" (STRING cell) and
     * plain numeric string from PoiCells.string() on a NUMERIC cell.
     */
    /**
     * Parse a nominal cell into a decimal. Diameter symbols (φ/Φ/Ф/⌀/∅) and whitespace are stripped
     * first, so "φ11.06" / "Ф28" — extremely common for "đường kính" dimensions — parse to 11.06 / 28
     * instead of being dropped (which silently lost the whole dimension's samples). A "{n1}-{n2}"
     * cell (e.g. "12-0.9") carries a leading token before the real nominal — the SECOND number is the
     * nominal (0.9), so it is taken rather than dropped. Genuinely non-numeric nominals ("MAX",
     * "Ngoại quan") still return null.
     */
    static BigDecimal parseNominal(String s) {
        if (s == null || s.trim().isEmpty()) return null;
        String cleaned = s.replaceAll("[φΦϕФ⌀∅\\s]", "");
        if (cleaned.isEmpty()) return null;
        try {
            return new BigDecimal(cleaned);
        } catch (NumberFormatException e) {
            // "{n1}-{n2}" range form (e.g. "12-0.9") — take the second number as the nominal.
            Matcher m = NOMINAL_RANGE.matcher(cleaned);
            if (m.matches()) return new BigDecimal(m.group(1));
            return null; // e.g. "MAX", "Ngoại quan" — not a parseable decimal
        }
    }

    // "{n1}-{n2}" nominal form: n1 is a leading token, n2 is the real nominal. Requires a digit
    // before the '-' so a plain negative nominal ("-0.5") is parsed as-is, not treated as a range.
    private static final Pattern NOMINAL_RANGE =
        Pattern.compile("\\d+(?:\\.\\d+)?-(\\d+(?:\\.\\d+)?)");


    /**
     * Locates the per-dimension verdict row (the "Đánh Giá" ○/△/× band below the data) by scanning
     * col A, so a template that shifts it off the canonical Excel row 57 (e.g. the "HÀNG QUÁ HẠN"
     * variant, which pushes it to row 58 with the long "Chú ý" legend beneath) is read from the right
     * row instead of overflowing verdict_symbol with the legend text. Mirrors {@link #findContVerdictRow}.
     * Scans strictly below the sample band so the high-up "Đánh giá cuối cùng" label is never matched.
     */
    static int findVerdictRow(Sheet main) {
        // Scan strictly below the sample band so the high-up "Đánh giá cuối cùng" label is never
        // matched; the per-dimension "Đánh Giá" band sits just under the data/stat rows.
        for (int r = LAST_VALUE_ROW + 1; r <= LAST_VALUE_ROW + 1 + VERDICT_SCAN_SPAN; r++) {
            String label = normalizeWs(PoiCells.string(cell(main, r, COL_LABEL)));
            if (label != null && label.toLowerCase().startsWith("đánh gi")) return r;
        }
        return ROW_VERDICT;
    }

    // The verdict band follows the stat rows below the data; scan a generous window past them.
    private static final int VERDICT_SCAN_SPAN = 30;

    // "Đánh giá cuối cùng" label is invariably at A18 (0-based row 17); scan col A to stay drift-tolerant.
    private static final int DEFAULT_FINAL_VERDICT_LABEL_ROW = 17;

    /** Locates the row of the "Đánh giá cuối cùng" label in col A; falls back to the canonical A18. */
    private static int findFinalVerdictLabelRow(Sheet main) {
        for (int r = 0; r <= 40; r++) {
            String label = normalizeWs(PoiCells.string(cell(main, r, COL_LABEL)));
            if (label != null && label.toLowerCase().startsWith("đánh giá cuối")) return r;
        }
        return DEFAULT_FINAL_VERDICT_LABEL_ROW;
    }

    // "Phân biệt" label is invariably at A5 (0-based row 4); scan col A to stay drift-tolerant.
    private static final int DEFAULT_DISTINCTION_LABEL_ROW = 4;

    /** Locates the row of the "Phân biệt" label in col A; falls back to the canonical A5. */
    private static int findDistinctionLabelRow(Sheet main) {
        for (int r = 0; r <= 20; r++) {
            String label = normalizeWs(PoiCells.string(cell(main, r, COL_LABEL)));
            if (label != null && label.toLowerCase().startsWith("phân biệt")) return r;
        }
        return DEFAULT_DISTINCTION_LABEL_ROW;
    }

    /** Splits G16 CSV lot list. */
    private static List<String> parseLots(String csv) {
        if (csv == null) return List.of();
        List<String> out = new ArrayList<>();
        // G16 separates received-date lots with ',', '/', or newlines depending on the supplier.
        for (String part : csv.split("[,/\\r\\n]+")) {
            String p = part.trim();
            if (!p.isEmpty()) out.add(p);
        }
        // TODO(b-iqc-ui): expand shorthand lot days (e.g. "2026.01.10,12,13" → full lot numbers)
        return out;
    }
}

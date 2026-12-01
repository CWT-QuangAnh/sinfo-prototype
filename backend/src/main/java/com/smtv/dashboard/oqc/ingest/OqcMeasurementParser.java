package com.smtv.dashboard.oqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import com.smtv.dashboard.oqc.ingest.excel.OqcText;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcDimension;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcFile;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcSample;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses the OQC "Data xuất hàng" shipping-inspection sheet (File 2 — one file = one lot).
 * Fixed-coordinate layout (D-OQC ground truth). All text cells are NFKC-normalized via {@link OqcText}
 * (D-OQC-5). Raw per-sample values are read from columns AK/AO/AS/AW/BA (0-based 36/40/44/48/52);
 * a cell is numeric → value, or text ("OK"/"NG"/"△") → valueText, or blank → skipped.
 */
@Component
public class OqcMeasurementParser {

    private static final Logger log = LoggerFactory.getLogger(OqcMeasurementParser.class);

    // 0-based header cells
    private static final int R_A4  = 3,  C_A  = 0;   // A4 model no
    private static final int R_K4  = 3,  C_K  = 10;  // K4 part no
    private static final int R_AA4 = 3,  C_AA = 26;  // AA4 part name
    private static final int R_K5  = 4;               // K5 drawing code (col K = 10)
    private static final int R_AL2 = 1,  C_AL = 37;  // AL2 customer name
    private static final int R_O7  = 6,  C_O  = 14;  // O7 lot no
    private static final int R_AC7 = 6,  C_AC = 28;  // AC7 inspection date
    private static final int R_A8  = 7;               // A8 overall judgment (col A = 0)
    private static final int R_AQ8 = 7,  C_AQ = 42;  // AQ8 approver
    private static final int R_AX8 = 7,  C_AX = 49;  // AX8 inspector
    private static final int R_O10 = 9;               // O10 quantity (col O = 14)
    private static final int R_AC10 = 9;              // AC10 ship date (col AC = 28)

    // 0-based measurement table
    private static final int FIRST_ITEM_ROW = 13; // Excel 14
    private static final int LAST_ITEM_ROW  = 42; // Excel 43
    private static final int C_ITEM_NAME = 1;  // col B
    private static final int C_ITEM_ALT  = 8;  // col I (fallback)
    private static final int C_SPEC      = 17; // col R — first column of the R:Y spec block
    private static final int C_METHOD    = 25; // col Z (also the exclusive end of the spec block)
    private static final int C_PRAN      = 32; // col AG
    private static final int[] VALUE_COLS = {36, 40, 44, 48, 52}; // AK/AO/AS/AW/BA
    // The green INS.RECORD evaluation block: one ○/△/✕ glyph per sample, aligned NO.1..NO.5.
    private static final int[] VERDICT_COLS = {56, 57, 58, 59, 60}; // BE/BF/BG/BH/BI

    // Date "26 . 05 .14" (after NFKC) → groups yy mm dd, tolerant of spaces around the dots.
    private static final Pattern YYMMDD =
        Pattern.compile("(\\d{1,2})\\s*\\.\\s*(\\d{1,2})\\s*\\.\\s*(\\d{1,2})");

    // "Inspection in progress" marker: when the operator writes this anywhere in the workbook, the lot
    // is not yet judged — it must be forced to PENDING regardless of A8 or the computed OK/NG. NFKC-
    // normalized + lower-cased so full-width/uppercase variants collapse; matched as a substring.
    private static final String IN_PROGRESS_MARKER = "đang kiểm tra";

    // A parenthesized 6-digit lot date in the filename, e.g. "... 35T (260704).xlsx". The drawing-code
    // token "(D01PK1001)" starts with a letter so it never matches; the trailing (yyMMdd) is the lot.
    private static final Pattern FILENAME_LOT = Pattern.compile("\\((\\d{6})");

    // Some factory OQC templates prepend blank spacer column(s), shifting the whole fixed-cell grid
    // right by a uniform offset (part no K4→L4, lot O7→P7, the green NO.1..NO.5 block AK→AL, …). The
    // canonical template carries the "(MODEL.NO.)" header label in column A (index 0); we locate that
    // label near the top-left and use its column as the offset, reading every fixed template cell at
    // C_x + offset. Absolute (merge-derived) columns are NOT shifted — only the C_* constants.
    private static final int MAX_COL_OFFSET = 6;        // spacer columns never exceed this in practice
    private static final int MODEL_NO_LABEL_ROW = R_A4 - 1; // the "(MODEL.NO.)" label sits directly above A4
    private static final String MODEL_NO_LABEL = "MODEL.NO"; // header anchor, uppercase, substring-matched

    /** Detect this sheet's spacer column offset from the "(MODEL.NO.)" header label (canonical column A
     *  → 0). Scans ONLY the canonical label row (directly above the A4 model value), left-to-right, so
     *  the leftmost match wins. Restricting to that row is deliberate: a pure spacer-shift keeps the
     *  label on the same row and only moves columns (fixed here), whereas structurally different
     *  templates put the label on another row — for those we return 0 and read at the legacy positions
     *  (a harmless registry skip) rather than force a wrong-cell parse that would fail the whole file.
     *  Returns 0 when the label is absent, preserving exact legacy behaviour (incl. test workbooks). */
    private static int detectColOffset(Sheet s) {
        for (int c = 0; c <= MAX_COL_OFFSET; c++) {
            String v = OqcText.normalize(PoiCells.string(cell(s, MODEL_NO_LABEL_ROW, c)));
            if (v != null && v.toUpperCase(Locale.ROOT).contains(MODEL_NO_LABEL)) return c;
        }
        return 0;
    }

    public ParsedOqcFile parse(byte[] xlsx) {
        return parse(xlsx, null);
    }

    /**
     * @param fileName source workbook filename (may be null) — used ONLY as a fallback to recover the
     *   lot no when the O7 cell was left blank (a file polled mid-edit, before the operator typed LOT
     *   NO). O7 always wins when present. Every OQC shipping file's name carries the lot date in parens.
     */
    public ParsedOqcFile parse(byte[] xlsx, String fileName) {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            if (wb.getNumberOfSheets() == 0) throw new IllegalStateException("OQC file: workbook has no sheets");
            Sheet s = wb.getSheetAt(0);
            int off = detectColOffset(s); // spacer-shifted templates: every C_* read is at C_x + off

            String modelNo  = OqcText.normalize(PoiCells.string(cell(s, R_A4, C_A + off)));
            String partNo   = OqcText.normalize(PoiCells.string(cell(s, R_K4, C_K + off)));
            String partName = OqcText.normalize(PoiCells.string(cell(s, R_AA4, C_AA + off)));
            String drawing  = OqcText.stripParens(PoiCells.string(cell(s, R_K5, C_K + off)));
            String customer = OqcText.stripLtdSuffix(OqcText.normalize(PoiCells.string(cell(s, R_AL2, C_AL + off))));
            String lotNo    = OqcText.normalize(PoiCells.string(cell(s, R_O7, C_O + off)));
            if (lotNo == null) lotNo = lotNoFromFileName(fileName); // O7 blank (mid-edit) → recover from name
            if (lotNo == null) throw new IllegalStateException(
                "OQC file: O7 lot no is blank and no (yyMMdd) in filename to recover it from");
            LocalDate prodDate = lotNoToDate(lotNo); // null when O7 is a plain lot no, not a yyMMdd date
            LocalDate insDate  = parseDate(PoiCells.string(cell(s, R_AC7, C_AC + off)));
            if (insDate == null) insDate = prodDate; // AC7 blank → use the lot-derived date
            if (prodDate == null) prodDate = insDate; // lot no isn't a date → use INS.DATE (both NOT NULL)
            if (prodDate == null) throw new IllegalStateException(
                "OQC file: lot no \"" + lotNo + "\" is not a date and INS.DATE (AC7) is blank — cannot derive production_date");
            LocalDate shipDate = parseDate(PoiCells.string(cell(s, R_AC10, C_AC + off)));
            Long qty       = longOrNull(PoiCells.numeric(cell(s, R_O10, C_O + off)));
            String judgment = OqcText.normalize(PoiCells.string(cell(s, R_A8, C_A + off)));
            String approver = OqcText.normalize(PoiCells.string(cell(s, R_AQ8, C_AQ + off)));
            String inspector = OqcText.normalize(PoiCells.string(cell(s, R_AX8, C_AX + off)));

            Map<Integer, CellRangeAddress> bMergeByRow = bAnchoredMerges(s, off);
            // Position-independent per-row match identity (see rowMatchIdentities). Computed once here:
            // the primary loop uses it to drop nameless footer/label rows (a tool list, a "COMMENT"
            // caption) that stray a value into the measurement region but are NOT numbered inspection
            // items; the continuation phase reuses it (via identityIndex) to match extra rounds.
            Map<Integer, String> identities = rowMatchIdentities(s, bMergeByRow, off);
            List<ParsedOqcDimension> dims = new ArrayList<>();
            List<ParsedOqcSample> samples = new ArrayList<>();
            int lastSeq = 0;
            for (int r = FIRST_ITEM_ROW; r <= LAST_ITEM_ROW; r++) {
                String groupName = null;
                CellRangeAddress bMerge = bMergeByRow.get(r);
                if (bMerge != null && bMerge.getLastRow() > bMerge.getFirstRow()) {
                    // grouped: B-anchored merge spans >1 row → group = top-left B; name = first
                    // non-empty cell to the right of the merge (col E for B:D, col I for B:H, ...).
                    groupName = OqcText.normalize(PoiCells.string(cell(s, bMerge.getFirstRow(), C_ITEM_NAME + off)));
                }
                String name = resolveItemName(s, r, bMergeByRow, off);

                List<ParsedOqcSample> rowSamples = readRowSamples(s, r, name, off);
                // Skip a nameless row that is either blank (trailing row) OR carries no match identity
                // (a footer/label with a stray value but no No. and no covering group merge — e.g.
                // "Danh sách dụng cụ đo" / "COMMENT"). A nameless SUB-SPEC of a merged item keeps its
                // carry-down identity, so it survives here and still receives its continuation rounds.
                if (name == null && (rowSamples.isEmpty() || identities.get(r) == null)) continue;

                int seqCell = intOrZero(PoiCells.numeric(cell(s, r, C_A + off))); // col A item seq
                int seq = seqCell > 0 ? seqCell : lastSeq; // carry across a multi-row A merge
                lastSeq = seq;

                String code = name != null ? name : "ROW-" + (r + 1); // honest fallback if both B and I blank
                String itemType = isNumericRow(rowSamples) ? "DIM" : "CHECK";
                dims.add(new ParsedOqcDimension(code, r, seq, groupName, itemType,
                    readSpec(s, r, off),
                    OqcText.normalize(PoiCells.string(cell(s, r, C_METHOD + off))),
                    OqcText.normalize(PoiCells.string(cell(s, r, C_PRAN + off)))));
                // re-key samples to the resolved code (rowSamples were built with the same code)
                for (ParsedOqcSample sm : rowSamples) {
                    samples.add(sm.value() != null
                        ? ParsedOqcSample.numeric(code, sm.row(), sm.measureSeq(), sm.value(), sm.verdict())
                        : ParsedOqcSample.text(code, sm.row(), sm.measureSeq(), sm.valueText()));
                }
            }

            // Continuation sheets (left→right) are extra measurement rounds of the SAME dimensions.
            // Stop at the first sheet with no readable values; samples are matched to primary dims by
            // a position-independent IDENTITY (groupName#name#subIndex — see rowMatchIdentities),
            // re-keyed to the primary dimension's row, with measure_seq offset by sheet position so the
            // natural key (…#code#row#measureSeq) stays unique across sheets.
            Map<String, ParsedOqcDimension> identityIndex = uniqueDimsByIdentity(dims, identities);
            // Tracks every code#row#measureSeq tuple emitted across ALL continuation sheets so a name
            // that is unique on the primary sheet but repeated on a single continuation sheet can't
            // collide with itself (both occurrences would otherwise resolve to the same target row +
            // seq range and violate uk_oqc_meas_natural). Scoped to one parse() call.
            Set<String> emittedContinuationKeys = new HashSet<>();
            for (int p = 1; p < wb.getNumberOfSheets(); p++) {
                Sheet cont = wb.getSheetAt(p);
                int contOff = detectColOffset(cont); // a continuation sheet may carry its own spacer shift
                if (!hasAnyValue(cont, contOff)) break; // first invalid sheet terminates the scan
                mergeContinuationSamples(cont, p, dims, identityIndex, samples, emittedContinuationKeys, contOff);
            }

            boolean inProgress = hasInProgressMarker(wb);

            return new ParsedOqcFile(modelNo, partNo, partName, drawing, customer, lotNo,
                prodDate, insDate, shipDate, qty, judgment, inProgress, inspector, approver, dims, samples);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse OQC measurement file", e);
        }
    }

    /** Item name from col B; fall back to col I; null when both blank. */
    private static String itemName(Sheet s, int r, int off) {
        String b = OqcText.normalize(PoiCells.string(cell(s, r, C_ITEM_NAME + off)));
        if (b != null) return b;
        return OqcText.normalize(PoiCells.string(cell(s, r, C_ITEM_ALT + off)));
    }

    /** Grouping-aware item name resolution, shared by the primary loop and continuation sheets so a
     *  B-anchored grouped item row resolves to the SAME name string on every sheet (required for
     *  name-matching via {@code byName} to work). Grouped (B-merge spans >1 row) → first non-blank cell
     *  right of the merge; ungrouped → col B, falling back to col I. The merge's own columns are already
     *  absolute (they carry any spacer shift), so only the constant-column fallbacks add {@code off}. */
    private static String resolveItemName(Sheet s, int r, Map<Integer, CellRangeAddress> bMergeByRow, int off) {
        CellRangeAddress bMerge = bMergeByRow.get(r);
        if (bMerge != null && bMerge.getLastRow() > bMerge.getFirstRow()) {
            return firstNonBlankFrom(s, r, bMerge.getLastColumn() + 1, off);
        }
        return itemName(s, r, off);
    }

    /** Primary dimensions keyed by match identity (see {@link #rowMatchIdentities}), keeping ONLY
     *  identities that are unique across the primary sheet (duplicates are dropped — an ambiguous
     *  identity is disambiguated by {@link #matchByNameAndRow} instead). A dimension whose row has no
     *  identity (a truly nameless row) is not indexed at all. */
    private static Map<String, ParsedOqcDimension> uniqueDimsByIdentity(
            List<ParsedOqcDimension> dims, Map<Integer, String> identities) {
        Map<String, ParsedOqcDimension> first = new HashMap<>();
        Set<String> dup = new HashSet<>();
        for (ParsedOqcDimension d : dims) {
            String identity = identities.get(d.row());
            if (identity == null) continue;
            if (first.putIfAbsent(identity, d) != null) dup.add(identity);
        }
        for (String k : dup) first.remove(k);
        return first;
    }

    /** Label for row r's B-anchored group, mirroring the primary loop's {@code ParsedOqcDimension
     *  .groupName()} computation but returning {@code ""} (not {@code null}) when ungrouped, so it can
     *  be concatenated straight into an identity string. */
    private static String groupLabelForIdentity(Sheet s, CellRangeAddress bMerge, int off) {
        if (bMerge != null && bMerge.getLastRow() > bMerge.getFirstRow()) {
            String g = OqcText.normalize(PoiCells.string(cell(s, bMerge.getFirstRow(), C_ITEM_NAME + off)));
            if (g != null) return g;
        }
        return "";
    }

    /** Per-row position-independent match identity: {@code groupLabel#resolvedName#subIndex}, computed
     *  IDENTICALLY on every sheet (primary and continuation) so a row can be matched to its counterpart
     *  regardless of absolute row position (rows may shift between sheets).
     *  <p>A row whose {@link #resolveItemName} is non-null gets {@code subIndex = 0} and becomes the
     *  "carry" name for any following blank-named rows in the SAME B-anchored group merge (identified by
     *  the merge's first row) — this recovers a vertically merged multi-line item name (e.g. a 2-line
     *  spec where only the first line's cell holds the text; POI leaves every other cell in the merge
     *  blank). Each inherited row gets an incrementing {@code subIndex} (1, 2, ...).
     *  <p>A blank-named row that is NOT inside the active carry's group merge (ungrouped, or the first
     *  row of a different/new group with no name of its own) has NO identity — absent from the returned
     *  map — and must never be matched (e.g. a tool-list footer row). */
    private static Map<Integer, String> rowMatchIdentities(Sheet s, Map<Integer, CellRangeAddress> bMergeByRow, int off) {
        Map<Integer, String> identities = new HashMap<>();
        String carryName = null;
        int carryGroupFirstRow = -1;
        int carrySubIndex = 0;
        for (int r = FIRST_ITEM_ROW; r <= LAST_ITEM_ROW; r++) {
            CellRangeAddress bMerge = bMergeByRow.get(r);
            String groupLabel = groupLabelForIdentity(s, bMerge, off);
            String resolvedName = resolveItemName(s, r, bMergeByRow, off);
            if (resolvedName != null) {
                identities.put(r, groupLabel + "#" + resolvedName + "#0");
                if (bMerge != null) {
                    carryName = resolvedName;
                    carryGroupFirstRow = bMerge.getFirstRow();
                    carrySubIndex = 0;
                } else {
                    carryName = null;
                    carryGroupFirstRow = -1;
                }
            } else if (bMerge != null && carryName != null && bMerge.getFirstRow() == carryGroupFirstRow) {
                carrySubIndex++;
                identities.put(r, groupLabel + "#" + carryName + "#" + carrySubIndex);
            }
            // else: nameless row with no active carry in this group → no identity (absent from the map)
        }
        return identities;
    }

    /** True when any cell of any sheet holds the "đang kiểm tra" marker (inspection still in progress).
     *  Scans every sheet's string cells (NFKC-normalized, case-insensitive substring) — a whole-workbook
     *  scan because the operator may write the note on any sheet, not just the primary. */
    private static boolean hasInProgressMarker(Workbook wb) {
        for (int p = 0; p < wb.getNumberOfSheets(); p++) {
            for (Row row : wb.getSheetAt(p)) {
                for (Cell c : row) {
                    if (c.getCellType() != CellType.STRING && c.getCellType() != CellType.FORMULA) continue;
                    String txt = OqcText.normalize(PoiCells.string(c));
                    if (txt != null && txt.toLowerCase(Locale.ROOT).contains(IN_PROGRESS_MARKER)) return true;
                }
            }
        }
        return false;
    }

    /** True when the fixed measurement region holds ≥1 readable value (numeric or non-blank text). */
    private static boolean hasAnyValue(Sheet s, int off) {
        for (int r = FIRST_ITEM_ROW; r <= LAST_ITEM_ROW; r++) {
            for (int c : VALUE_COLS) {
                Cell cell = cell(s, r, c + off);
                if (PoiCells.numeric(cell) != null) return true;
                if (OqcText.normalize(PoiCells.string(cell)) != null) return true;
            }
        }
        return false;
    }

    /** Re-emit one continuation sheet's rows as extra samples of the primary lot. Each row is matched
     *  to a primary dimension by its position-independent match identity (see {@link
     *  #rowMatchIdentities}) — unique identity → direct; ambiguous/absent identity → fall back to exact
     *  row when a raw (non-inherited) name exists — re-keyed to that dimension's code + row, with
     *  measure_seq offset by the sheet position. Unmatched rows are skipped with a WARN, including rows
     *  with values but no name and no covering group (e.g. a tool-list footer). Item names/identities
     *  are resolved with the SAME logic as the primary loop, so a B-anchored grouped item row — or a
     *  blank-named row that inherits its name from an earlier row in the SAME group merge (a vertically
     *  merged multi-line item name) — resolves to the same identity string the primary loop produced for
     *  that dimension; this is what lets it match despite row shifts between sheets.
     *  {@code emittedKeys} guards against an identity that is unique on the primary sheet but repeated
     *  across TWO+ rows of a single continuation sheet — both would otherwise resolve to the same
     *  target row + measure_seq range and collide on uk_oqc_meas_natural; the second (and any later)
     *  occurrence is dropped with a WARN, keeping the first. */
    private static void mergeContinuationSamples(Sheet s, int sheetPos, List<ParsedOqcDimension> primaryDims,
                                          Map<String, ParsedOqcDimension> identityIndex, List<ParsedOqcSample> out,
                                          Set<String> emittedKeys, int off) {
        int base = sheetPos * 5; // sheet 1 → 6..10, sheet 2 → 11..15
        Map<Integer, CellRangeAddress> bMergeByRow = bAnchoredMerges(s, off);
        Map<Integer, String> identities = rowMatchIdentities(s, bMergeByRow, off);
        for (int r = FIRST_ITEM_ROW; r <= LAST_ITEM_ROW; r++) {
            String name = resolveItemName(s, r, bMergeByRow, off); // raw name; null for inherited sub-spec rows
            List<ParsedOqcSample> rowSamples = readRowSamples(s, r, name, off);
            if (rowSamples.isEmpty()) continue; // no readable values on this row → nothing to attach

            String identity = identities.get(r);
            ParsedOqcDimension target = identity != null ? identityIndex.get(identity) : null;
            if (target == null && name != null) target = matchByNameAndRow(primaryDims, name, r); // exact-row safety net
            if (target == null) {
                log.warn("OQC continuation sheet '{}' row {}: item \"{}\" (identity {}) has no matching primary dimension — skipped",
                    s.getSheetName(), r + 1, name != null ? name : "<nameless>", identity != null ? identity : "<none>");
                continue;
            }
            for (ParsedOqcSample sm : rowSamples) {
                int seq = base + sm.measureSeq(); // sm.measureSeq() is 1..5 within this sheet
                String key = target.code() + "#" + target.row() + "#" + seq;
                if (!emittedKeys.add(key)) {
                    log.warn("OQC continuation sheet '{}' row {}: item \"{}\" duplicates a key already "
                        + "emitted for row {} seq {} — sample dropped to avoid a duplicate measurement key",
                        s.getSheetName(), r + 1, name, target.row(), seq);
                    continue;
                }
                out.add(sm.value() != null
                    ? ParsedOqcSample.numeric(target.code(), target.row(), seq, sm.value(), sm.verdict())
                    : ParsedOqcSample.text(target.code(), target.row(), seq, sm.valueText()));
            }
        }
    }

    /** A primary dimension with this exact name AND this exact source row, if any. */
    private static ParsedOqcDimension matchByNameAndRow(List<ParsedOqcDimension> dims, String name, int row) {
        for (ParsedOqcDimension d : dims) {
            if (d.code().equals(name) && d.row() == row) return d;
        }
        return null;
    }

    /** B-anchored (firstCol == col B) merged regions, keyed by every row they cover, for fast lookup.
     *  The "B" column is the canonical {@code C_ITEM_NAME} plus this sheet's spacer {@code off}. */
    private static Map<Integer, CellRangeAddress> bAnchoredMerges(Sheet s, int off) {
        Map<Integer, CellRangeAddress> byRow = new HashMap<>();
        for (CellRangeAddress m : s.getMergedRegions()) {
            if (m.getFirstColumn() != C_ITEM_NAME + off) continue; // only B-anchored merges define groups
            for (int r = m.getFirstRow(); r <= m.getLastRow(); r++) byRow.put(r, m);
        }
        return byRow;
    }

    /** First non-blank normalized cell in row r at column >= startCol (the grouped item's name). The
     *  name sits between the B-merge and the spec column (col R), so the scan stops before C_SPEC —
     *  otherwise a blank name cell would walk right and mis-grab the spec text as the item name.
     *  {@code startCol} is already absolute (merge-derived); only the C_SPEC bound adds {@code off}. */
    private static String firstNonBlankFrom(Sheet s, int r, int startCol, int off) {
        int end = Math.min(startCol + 16, C_SPEC + off);
        for (int c = startCol; c < end; c++) {
            String v = OqcText.normalize(PoiCells.string(cell(s, r, c)));
            if (v != null) return v;
        }
        return null;
    }

    /** The row's spec text, read across the WHOLE R:Y block (C_SPEC .. C_METHOD-1), not just col R.
     *  Most rows merge R:Y into one cell, but the operator may split that block into two or more
     *  sub-merges and type one fragment into each — e.g. R="Φ", S:Y="34.4±0.2", or R:S="2-",
     *  T:Y="4.6±0.05", or R:T="0.0098", U:Y="Nm trở xuống". Reading col R alone truncates those to
     *  "Φ" / "2-", which carry no tolerance clause, so {@link OqcSpecParser} finds no window and the
     *  item never auto-provisions a dimension — it loses its SPC band despite having numeric readings.
     *  Fragments are joined with NO separator: the sheet's own single-cell convention writes value and
     *  unit unspaced ("0.49Ｎｍ trở lên"), and a spurious space would break the tolerance patterns.
     *  Blank cells (including the non-anchor cells POI reports for a merge) are skipped; an all-blank
     *  block yields null, matching the previous behaviour for a spec-less row.
     *  <p>Fragments are only appended while they leave the spec READABLE, because the same block also
     *  carries a printed-form artefact: a tolerance re-drawn stacked over two lines in two extra columns
     *  ("+"/"-" in W above "0.3"/"0.2" in X) that merely duplicates a clause col S already states in
     *  full. Appending it turns a readable "22.34+0.3/-0.2" into unparseable noise and the item loses
     *  its band. So the result is the shortest prefix {@link OqcSpecParser} can read, extended by any
     *  further fragment that does not CHANGE the window it read — that keeps a trailing unit
     *  ("Dưới"+"0.0029"+"Nm") on the displayed spec while refusing a fragment that would alter the band.
     *  Safe for the split-merge cases above — none of their leading fragments ("Φ", "2-", "0.0098")
     *  parses alone — and a row whose tolerance lives ONLY in the stacked columns finds no readable
     *  prefix at all and still falls through to the whole-block join. */
    private static String readSpec(Sheet s, int r, int off) {
        List<String> parts = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        String best = null;                       // shortest readable prefix, plus harmless tail
        Optional<OqcSpecParser.Spec> bestSpec = Optional.empty();
        for (int c = C_SPEC + off; c < C_METHOD + off; c++) {
            String v = OqcText.normalize(PoiCells.string(cell(s, r, c)));
            if (v == null) continue;
            parts.add(v);
            sb.append(v);
            Optional<OqcSpecParser.Spec> cur = OqcSpecParser.parse(sb.toString());
            if (cur.isEmpty()) continue;
            if (best == null) { best = sb.toString(); bestSpec = cur; }
            else if (cur.equals(bestSpec)) best = sb.toString();
        }
        if (best != null) return applyStackedSigns(best, parts);
        String sole = soleReadableFragment(parts);
        if (sole != null) return applyStackedSigns(sole, parts);
        String stacked = stackedOnlySpec(parts);
        if (stacked != null) return stacked;
        return sb.isEmpty() ? null : sb.toString();
    }

    /** A stacked-tolerance SIGN cell: nothing but "+"/"-", one per line, as the printed form draws the
     *  two deviations one above the other. Two lines exactly — a two-sided tolerance is the only shape
     *  this repair understands, and a single "-" line leaves which deviation it belongs to ambiguous. */
    private static final Pattern STACKED_SIGNS = Pattern.compile("^\\s*([+-])\\s*\\n\\s*([+-])\\s*$");

    /** The magnitude cell beside it: the two deviations, unsigned, one per line ("0.1" over "0.2"). */
    private static final Pattern STACKED_MAGNITUDES =
        Pattern.compile("^\\s*([0-9]+(?:\\.[0-9]+)?)\\s*\\n\\s*([0-9]+(?:\\.[0-9]+)?)\\s*$");

    /** A sign cell holding a SINGLE sign: drawn when one deviation is zero — zero needs no sign, so
     *  the printed form writes only the non-zero one's ("-" beside "0" over "0.1" → 0/-0.1). */
    private static final Pattern LONE_STACKED_SIGN = Pattern.compile("^\\s*([+-])\\s*$");

    /** Restores a deviation sign the inline clause dropped, using the stacked sign column beside it.
     *  <p>The R:Y block often re-draws the tolerance stacked over two lines in two extra columns — a
     *  sign column ("+" over "-") next to a magnitude column ("0.1" over "0.2"). Usually that merely
     *  repeats what the inline cell already states in full ("22.34+0.3/-0.2"), which is why
     *  {@link #readSpec} refuses to append it. But an operator may type the inline clause WITHOUT the
     *  second sign — "2.22+0.1/0.2" for a drawing that reads +0.1/-0.2 — and {@link
     *  com.smtv.dashboard.iqc.ingest.excel.ToleranceParser} reads an unsigned deviation as positive.
     *  The band then lands entirely above the readings and every sample plots as NG, contradicting the
     *  sheet's own ○ judgement (D20A33097003A "Hình dạng R đầu phần vấu": [2.32,2.42] vs readings
     *  2.10…2.26). The stacked columns are where the drawing records the signs, so they win.
     *  <p>Only the SIGNS are taken, never the nominal: the same two columns also sit beside rows whose
     *  block holds two independent callouts ("R2.22" + "1.72+0.1/-0.2"), where the measured nominal is
     *  the second one — rebuilding the spec from the stacked pair would band that item against the
     *  radius instead. And the rewrite fires only when the stacked MAGNITUDES equal the inline clause's,
     *  in order, so it is the same callout stated twice rather than a different one; anything else is
     *  left exactly as written. */
    /** Any decimal number, used only to COUNT the callouts sitting ahead of a stacked sign column. */
    private static final Pattern ANY_DECIMAL = Pattern.compile("[0-9]+(?:\\.[0-9]+)?");

    /** Builds the spec from the stacked columns when they hold the ONLY tolerance in the block.
     *  <p>Runs last, after every inline reading has failed: the leading cells state a bare nominal with
     *  no tolerance clause ("φ5.03", "22.34") and the deviations exist solely as a sign column over a
     *  magnitude column. Joined verbatim that block reads "φ5.03+\n-0.1\n0.03", which no tolerance
     *  pattern matches, so the item auto-provisioned no dimension and silently lost its SPC band —
     *  ≈1500 items across 19 distinct spec shapes. Pairing the two columns line-wise recovers exactly
     *  what the drawing draws.
     *  <p>Guarded on the lead-in holding exactly ONE number: two callouts ahead of the sign column
     *  ("R2.22" + "1.72") give no basis to decide which feature the deviations belong to, and banding
     *  the item against the wrong one is worse than showing no chart — those keep the joined block. */
    private static String stackedOnlySpec(List<String> parts) {
        for (int i = 1; i + 1 < parts.size(); i++) {
            Matcher mags = STACKED_MAGNITUDES.matcher(parts.get(i + 1));
            if (!mags.matches()) continue;
            String lead = String.join("", parts.subList(0, i));
            if (countDecimals(lead) != 1) continue;
            String clause = stackedClause(parts.get(i), mags.group(1), mags.group(2));
            if (clause == null) continue;
            String candidate = lead + clause;
            if (OqcSpecParser.parse(candidate).isPresent()) return candidate;
        }
        return null;
    }

    /** Pairs the sign cell with the two stacked magnitudes into a "dev1/dev2" clause, or null when the
     *  pairing is ambiguous. Two signs pair line-wise. A LONE sign is accepted only when exactly one
     *  magnitude is zero: zero carries no sign, so the sign can only belong to the non-zero line —
     *  confirmed in-template, where the next month's copy of the same row states "φ23.2 0/-0.1" inline.
     *  A zero deviation is written unsigned with a leading space, matching that inline form (gluing
     *  "0" straight onto "φ23.2" would misread the nominal as 23.20). A lone sign over two non-zero
     *  magnitudes stays refused — either pairing is a guess, and a wrong band is worse than no chart. */
    private static String stackedClause(String signCell, String mag1, String mag2) {
        Matcher signs = STACKED_SIGNS.matcher(signCell);
        if (signs.matches()) return signs.group(1) + mag1 + "/" + signs.group(2) + mag2;
        Matcher lone = LONE_STACKED_SIGN.matcher(signCell);
        if (!lone.matches()) return null;
        boolean zero1 = isZero(mag1), zero2 = isZero(mag2);
        if (zero1 == zero2) return null;
        return zero1 ? " 0/" + lone.group(1) + mag2 : lone.group(1) + mag1 + "/0";
    }

    private static boolean isZero(String magnitude) {
        return Double.parseDouble(magnitude) == 0.0;
    }

    private static int countDecimals(String s) {
        Matcher m = ANY_DECIMAL.matcher(s);
        int n = 0;
        while (m.find()) n++;
        return n;
    }

    private static String applyStackedSigns(String spec, List<String> parts) {
        for (int i = 0; i + 1 < parts.size(); i++) {
            Matcher signs = STACKED_SIGNS.matcher(parts.get(i));
            if (!signs.matches()) continue;
            Matcher mags = STACKED_MAGNITUDES.matcher(parts.get(i + 1));
            if (!mags.matches()) continue;
            String repaired = rewriteClauseSigns(spec, signs.group(1), mags.group(1),
                                                       signs.group(2), mags.group(2));
            if (repaired != null) return repaired;
        }
        return spec;
    }

    /** Rewrites the trailing "{@code dev1/dev2}" clause of {@code spec} to carry the stacked signs, when
     *  its two magnitudes are exactly {@code mag1}/{@code mag2}. Returns null when the clause is absent,
     *  states different magnitudes, or the rewrite would not read back as a spec — the caller then keeps
     *  the original string. */
    private static String rewriteClauseSigns(String spec, String s1, String mag1, String s2, String mag2) {
        Matcher clause = Pattern.compile("([+-]?)\\s*" + Pattern.quote(mag1)
                                       + "\\s*/\\s*([+-]?)\\s*" + Pattern.quote(mag2) + "\\s*$")
            .matcher(spec);
        if (!clause.find()) return null;
        String repaired = spec.substring(0, clause.start()) + s1 + mag1 + "/" + s2 + mag2;
        if (repaired.equals(spec)) return spec;
        return OqcSpecParser.parse(repaired).isPresent() ? repaired : null;
    }

    /** Last resort when no PREFIX of the block reads: the block holds several independent drawing
     *  callouts rather than one spec split across cells, so joining them can only produce nonsense
     *  ("R2.22" + "1.72+0.1/-0.2" → a bogus 2.221 nominal). What marks the measurable one is its
     *  TOLERANCE CLAUSE — an untoleranced radius or diameter callout is a shape note, not a dimension.
     *  Returns that fragment only when it is the SOLE readable one; two readable callouts give no basis
     *  to choose, and banding the item against the wrong feature is worse than showing no chart, so the
     *  caller keeps the whole block (which, being unparseable, yields no dimension as before). */
    private static String soleReadableFragment(List<String> parts) {
        String found = null;
        for (String p : parts) {
            if (OqcSpecParser.parse(p).isEmpty()) continue;
            if (found != null) return null;
            found = p;
        }
        return found;
    }

    private static boolean isNumericRow(List<ParsedOqcSample> rowSamples) {
        for (ParsedOqcSample sm : rowSamples) if (sm.value() != null) return true;
        return false;
    }

    private static int intOrZero(BigDecimal b) { return b == null ? 0 : b.intValue(); }

    /** Read the 5 value cells of one item row. Numeric → value (with the aligned ○/△/✕ glyph from the
     *  green evaluation block); non-blank text → valueText; blank → skip. */
    private static List<ParsedOqcSample> readRowSamples(Sheet s, int r, String name, int off) {
        String code = name != null ? name : "ROW-" + (r + 1);
        List<ParsedOqcSample> out = new ArrayList<>();
        for (int i = 0; i < VALUE_COLS.length; i++) {
            int seq = i + 1;
            BigDecimal num = PoiCells.numeric(cell(s, r, VALUE_COLS[i] + off));
            if (num != null) {
                String verdict = glyphToVerdict(PoiCells.string(cell(s, r, VERDICT_COLS[i] + off)));
                out.add(ParsedOqcSample.numeric(code, r, seq, num, verdict));
                continue;
            }
            String txt = OqcText.normalize(PoiCells.string(cell(s, r, VALUE_COLS[i] + off)));
            if (txt != null) out.add(ParsedOqcSample.text(code, r, seq, txt));
            // blank cell → skip
        }
        return out;
    }

    /** Map a per-sample evaluation glyph (the green INS.RECORD block) to OK/WARN/NG; null when blank or
     *  unrecognised. NFKC-normalize first so full-width variants collapse. */
    private static String glyphToVerdict(String raw) {
        String n = OqcText.normalize(raw);
        if (n == null) return null;
        return switch (n) {
            case "○", "◯", "O", "o", "OK" -> "OK";
            case "△", "▲", "∆", "Δ"       -> "WARN";
            case "✕", "×", "✗", "x", "X", "NG" -> "NG";
            default -> {
                log.warn("OQC: unrecognised per-sample verdict glyph \"{}\" → null", n);
                yield null;
            }
        };
    }

    private static Cell cell(Sheet s, int r, int c) {
        Row row = s.getRow(r);
        return row == null ? null : row.getCell(c);
    }

    private static Long longOrNull(BigDecimal b) { return b == null ? null : b.longValue(); }

    /** Recover the lot no (yyMMdd) from the workbook's filename when O7 was left blank — every OQC
     *  shipping file's name ends with the lot date in parens, e.g. "... 35T (260704).xlsx". Uses the
     *  LAST such token (the date sits after the drawing-code parens). Null when the name has none. */
    static String lotNoFromFileName(String fileName) {
        if (fileName == null) return null;
        Matcher m = FILENAME_LOT.matcher(fileName);
        String found = null;
        while (m.find()) found = m.group(1);
        return found;
    }

    /** "260514" → 2026-05-14 (yy → 2000+yy). Returns null when {@code lotNo} isn't a yyMMdd calendar
     *  date — real files often hold a plain lot number (e.g. "26001"); the caller then derives
     *  production_date from the inspection date (AC7) instead of rejecting the file. */
    private static LocalDate lotNoToDate(String lotNo) {
        String d = lotNo.trim();
        if (!d.matches("\\d{6}")) return null;
        try {
            int yy = Integer.parseInt(d.substring(0, 2));
            int mm = Integer.parseInt(d.substring(2, 4));
            int dd = Integer.parseInt(d.substring(4, 6));
            return LocalDate.of(2000 + yy, mm, dd);
        } catch (RuntimeException e) {
            return null; // 6 digits but not a valid calendar date (e.g. "261399")
        }
    }

    /** Parse a "yy . mm . dd" date cell (after NFKC). Returns null when blank or no full match
     *  (e.g. the SHIP DATE "．．" placeholder) — caller decides whether null is fatal. */
    private static LocalDate parseDate(String raw) {
        String n = OqcText.normalize(raw);
        if (n == null) return null;
        Matcher m = YYMMDD.matcher(n);
        if (!m.find()) return null;
        try {
            int yy = Integer.parseInt(m.group(1));
            int mm = Integer.parseInt(m.group(2));
            int dd = Integer.parseInt(m.group(3));
            return LocalDate.of(2000 + yy, mm, dd);
        } catch (RuntimeException e) {
            log.warn("OQC: unparseable date cell \"{}\" → null", n);
            return null;
        }
    }
}

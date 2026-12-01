package com.smtv.dashboard.ipqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Header-anchored POI parser for IPQC result workbooks. Two modes by {@link MachineLayout.ShiftMode}:
 *  SHEET_SUFFIX (one lot per "(9H)/(13H)/(16H)" sheet) and GIO_COLUMN (one sheet, shift in a "Giờ"
 *  column → pivots to up to 3 lots — see {@link #parsePivot}). */
@Component
public class IpqcResultParser {

    // Shift token in a sheet name: usually "(9h)" but real sheets also write "( 13H)", "(top2e) 9H",
    // or a bare trailing "9h". Anchor on ( / whitespace / start and ) / whitespace / end so the token
    // is a standalone shift marker, not digits embedded in a SKU.
    private static final Pattern SHIFT_SUFFIX =
        Pattern.compile("(?:^|[(\\s])\\s*(9h|13h|16h)\\s*(?:[)\\s]|$)", Pattern.CASE_INSENSITIVE);

    // The model embedded in the JAM/COIL sheet title: "… MÁY JAM MODEL MCA-15TL" → "MCA-15TL". Captures
    // to end-of-line (not one token) so a model with stray spaces — "MCA-35T( R)", "SMT 15AC" — isn't
    // truncated; cleanModel() then strips those internal spaces.
    private static final Pattern TITLE_MODEL = Pattern.compile("(?i)model\\s+(.+)$");

    // The inspector label in the JAM production header ("Người đảm nhiệm", occasionally "Người kiểm tra").
    private static final Pattern OPERATOR_LABEL = Pattern.compile(
        "người\\s*(?:đảm\\s*nhiệm|kiểm\\s*tra)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    // Leader run around the value: whitespace, colons, dot-leaders ("……"), full-width dots/spaces.
    private static final Pattern OPERATOR_LEADERS = Pattern.compile("^[\\s:．.…·　]+|[\\s．.…·　]+$");

    public ParsedResultFile.File parse(byte[] bytes, MachineLayout layout) {
        try (Workbook wb = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
            return layout.shiftMode() == MachineLayout.ShiftMode.GIO_COLUMN
                ? parsePivot(wb, layout)
                : parseSuffix(wb, layout);
        } catch (Exception e) {
            throw new IllegalStateException("IPQC result parse failed: " + e.getMessage(), e);
        }
    }

    // ---- SHEET_SUFFIX family (JAM/COIL/TAPE) --------------------------------

    private ParsedResultFile.File parseSuffix(Workbook wb, MachineLayout layout) {
        List<ParsedResultFile.Lot> lots = new ArrayList<>();
        for (int i = 0; i < wb.getNumberOfSheets(); i++) {
            Sheet sheet = wb.getSheetAt(i);
            Matcher sm = SHIFT_SUFFIX.matcher(sheet.getSheetName());
            if (!sm.find()) continue;
            String shift = sm.group(1).toUpperCase(Locale.ROOT);
            lots.add(parseSheetAsLot(sheet, layout, shift));
        }
        // Single-sheet form (early-month files): the sheet is named by SKU with no "(9h)" suffix, so the
        // loop above matches nothing. The shift then lives inside the sheet ("Thời Gian Sản Xuất : 9h" /
        // "Ca 1"). Parse each data-bearing sheet as one lot rather than dropping the whole file.
        if (lots.isEmpty()) {
            for (int i = 0; i < wb.getNumberOfSheets(); i++) {
                Sheet sheet = wb.getSheetAt(i);
                if (findRowWithColA(sheet, "stt") < 0) continue;   // not a data sheet
                String shift = shiftFromSheet(sheet);
                lots.add(parseSheetAsLot(sheet, layout, shift == null ? "NA" : shift));
            }
        }
        return new ParsedResultFile.File(lots);
    }

    // The shift written inside the sheet header ("Thời Gian Sản Xuất : …"), used when the sheet name
    // carries no "(9h)" suffix: an inspection hour ("9h/13h/16h") or a shift number ("Ca 1/2/3").
    private static final Pattern HOUR_SHIFT = Pattern.compile("(9h|13h|16h)", Pattern.CASE_INSENSITIVE);
    private static final Pattern CA_SHIFT =
        Pattern.compile("ca\\s*([1-3])", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private String shiftFromSheet(Sheet sheet) {
        String v = labelValue(sheet, "thời gian sản xuất");
        if (v == null) return null;
        String s = Normalizer.normalize(v, Normalizer.Form.NFC);
        Matcher h = HOUR_SHIFT.matcher(s);
        if (h.find()) return h.group(1).toUpperCase(Locale.ROOT);
        Matcher ca = CA_SHIFT.matcher(s);
        if (ca.find()) return "Ca " + ca.group(1);
        return null;
    }

    private ParsedResultFile.Lot parseSheetAsLot(Sheet sheet, MachineLayout layout, String shift) {
        int headerRow = findRowWithColA(sheet, "stt");
        if (headerRow < 0) throw new IllegalStateException("no STT header row in sheet " + sheet.getSheetName());
        Row header = sheet.getRow(headerRow);

        String model = resolveModel(sheet, layout);
        String sku = skuOrFallback(labelValue(sheet, layout.skuLabel()), model, sheet.getSheetName());
        int stdCol = layout.hasStdColumn() ? findColContaining(header, "tiêu chuẩn") : -1;
        List<Integer> sampleCols = sampleColumns(sheet, headerRow);
        String verdict = lotVerdict(sheet);
        int endRow = dataEndRow(sheet, headerRow);
        int verdictCol = IpqcVerdictColumn.locate(
            sheet, headerRow, sampleCols.get(sampleCols.size() - 1), endRow);

        List<ParsedResultFile.Item> items = new ArrayList<>();
        int ordinal = 0;
        String carriedStt = null, carriedName = null;
        // No-std-column sheets (JAM) embed tolerance(s) in the name; a merged item cell can carry one
        // range per measured dimension, each with its own data row. Track the block so a continuation
        // row picks the next range — otherwise the rows look like identical, limit-less duplicates.
        List<String> blockRanges = List.of();
        String blockLabel = null;
        int blockIdx = 0;
        for (int r = headerRow + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String colA = norm(PoiCells.string(row.getCell(0)));
            if (isSectionBreak(colA)) break;            // "ii  mục người thao tác" etc.
            String stt = PoiCells.string(row.getCell(0));
            String name = PoiCells.string(row.getCell(1));
            // a value-bearing continuation row (no name) inherits the carried label
            List<BigDecimal> readings = new ArrayList<>();
            boolean anyMark = false;
            for (int c : sampleCols) {
                String cell = PoiCells.string(row.getCell(c));
                if (cell == null) continue;
                anyMark = true;
                readings.addAll(IpqcResultValues.readings(cell));
            }
            if (name != null) {
                carriedStt = stt; carriedName = name;
                blockRanges = stdCol < 0 ? IpqcResultValues.specTokensInText(name) : List.of();
                blockLabel = blockRanges.isEmpty() ? null : IpqcResultValues.stripSpecTokens(name);
                blockIdx = 0;
            } else if (anyMark) {
                blockIdx++;                             // next dimension within the merged block
            }
            if (!anyMark) continue;                     // not an inspection row
            if (carriedName == null) continue;          // values with no label seen yet — skip defensively
            String std = stdCol >= 0 ? PoiCells.string(row.getCell(stdCol)) : null;
            String itemName = carriedName;
            if (std == null && !blockRanges.isEmpty()) {  // derive the spec from the name's range list
                std = blockIdx < blockRanges.size() ? blockRanges.get(blockIdx) : null;
                if (blockLabel != null) itemName = blockLabel;
            }
            items.add(buildItem(++ordinal, name == null ? carriedStt : stt,
                itemName, std, readings, dimVerdict(row, verdictCol)));
        }
        return new ParsedResultFile.Lot(sku, model, shift, verdict, operatorValue(sheet, layout), null,
            machineNo(sheet), items, null, 0);
    }

    /** The sheet's "Máy số" — part of the lot's natural key, so two machines running the same mã in
     *  the same shift stay two lots. Null when the header omits or mistypes it; the ingestion service
     *  then falls back to the file name, as it already does for machine and inspection date. */
    private String machineNo(Sheet sheet) {
        return IpqcMachineNo.fromLabel(labelValue(sheet, "máy số")).orElse(null);
    }

    /** The row's per-dimension phán định, or null when the sheet has no verdict column (pre-July files) or
     *  left this row unjudged. Never inferred from the readings: only the factory's own mark counts, so a
     *  blank stays "trống" instead of being reported as OK. */
    private String dimVerdict(Row row, int verdictCol) {
        if (verdictCol < 0) return null;
        return IpqcResultValues.verdictGlyph(PoiCells.string(row.getCell(verdictCol)));
    }

    /** The last data row: the row above the footer/section break ("Ⅱ Mục Người thao tác", "* …"), else the
     *  sheet's last row. Bounds the column scan so footer signatures can't pose as dimension data. */
    private int dataEndRow(Sheet sheet, int headerRow) {
        for (int r = headerRow + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            if (isSectionBreak(norm(PoiCells.string(row.getCell(0))))) return r - 1;
        }
        return sheet.getLastRowNum();
    }

    private ParsedResultFile.Item buildItem(int ordinal, String stt, String name, String std,
                                            List<BigDecimal> readings, String verdict) {
        boolean numeric = !readings.isEmpty();
        String type = numeric ? "dim" : "check";
        BigDecimal lsl = null, usl = null, nominal = null;
        String unit = null;
        if (numeric && std != null) {
            var w = IpqcResultValues.specFromStd(std).orElse(null);
            if (w != null) { lsl = w.lsl(); usl = w.usl(); nominal = w.nominal(); unit = w.unit(); }
        }
        return new ParsedResultFile.Item(trim8(stt), name, type, std, unit, nominal, lsl, usl, verdict, readings);
    }

    // ---- GIO_COLUMN family (ASSY) — filled in Task 6 ------------------------

    ParsedResultFile.File parsePivot(Workbook wb, MachineLayout layout) {
        Sheet sheet = wb.getSheetAt(0);
        int headerRow = findRowWithColA(sheet, "stt");
        if (headerRow < 0) throw new IllegalStateException("no STT header row (ASSY)");
        Row header = sheet.getRow(headerRow);

        String model = resolveModel(sheet, layout);
        String sku = skuOrFallback(labelValue(sheet, layout.skuLabel()), model, sheet.getSheetName());
        int stdCol = findColContaining(header, "tiêu chuẩn");
        int gioCol = findColContaining(header, layout.shiftColumn());
        if (gioCol < 0) throw new IllegalStateException("no '" + layout.shiftColumn() + "' shift column");
        // sample columns: header cells to the right of the Giờ column with a sample number (1..16)
        List<Integer> sampleCols = new ArrayList<>();
        for (int c = gioCol + 1; c < header.getLastCellNum(); c++) {
            String v = PoiCells.string(header.getCell(c));
            if (v != null && SAMPLE_MARKER.matcher(v.trim()).matches()) sampleCols.add(c);
        }
        String verdict = lotVerdict(sheet);
        int endRow = dataEndRow(sheet, headerRow);
        int verdictCol = sampleCols.isEmpty() ? -1 : IpqcVerdictColumn.locate(
            sheet, headerRow, sampleCols.get(sampleCols.size() - 1), endRow);

        // shift -> ordered items
        java.util.Map<String, List<ParsedResultFile.Item>> byShift = new java.util.LinkedHashMap<>();
        java.util.Map<String, Integer> ord = new java.util.HashMap<>();
        String carriedStt = null, carriedName = null;
        for (int r = headerRow + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String colA = norm(PoiCells.string(row.getCell(0)));
            if (isSectionBreak(colA)) break;
            String stt = PoiCells.string(row.getCell(0));
            String name = PoiCells.string(row.getCell(1));
            if (name != null) { carriedStt = stt; carriedName = name; }
            String shiftRaw = PoiCells.string(row.getCell(gioCol));
            if (shiftRaw == null) continue;
            String shift = shiftRaw.trim().toUpperCase(Locale.ROOT);
            if (!shift.matches("\\d{1,2}H")) continue;
            if (carriedName == null) continue;
            List<BigDecimal> readings = new ArrayList<>();
            boolean anyMark = false;
            for (int c : sampleCols) {
                String cell = PoiCells.string(row.getCell(c));
                if (cell == null) continue;
                anyMark = true;
                readings.addAll(IpqcResultValues.readings(cell));
            }
            if (!anyMark) continue;
            String std = stdCol >= 0 ? PoiCells.string(row.getCell(stdCol)) : null;
            int o = ord.merge(shift, 1, Integer::sum);
            byShift.computeIfAbsent(shift, k -> new ArrayList<>())
                .add(buildItem(o, name == null ? carriedStt : stt, carriedName, std, readings,
                    dimVerdict(row, verdictCol)));
        }

        String operator = operatorValue(sheet, layout);
        String machineNo = machineNo(sheet);
        List<ParsedResultFile.Lot> lots = new ArrayList<>();
        for (var e : byShift.entrySet()) {
            lots.add(new ParsedResultFile.Lot(sku, model, e.getKey(), verdict, operator, null, machineNo,
                e.getValue(), null, 0));
        }
        return new ParsedResultFile.File(lots);
    }

    // ---- shared header-anchored helpers -------------------------------------

    // a sample-marker cell: a circled ①..⑩ or a bare 1..20. The real forms run to ⑩ (JAM/COIL) or a
    // bare 1..16 (ASSY/TAPE); an earlier ①..⑦ / 1..7 cap silently dropped sample columns 8+.
    static final Pattern SAMPLE_MARKER = Pattern.compile("[①②③④⑤⑥⑦⑧⑨⑩]|[1-9]|1[0-9]|20");

    private List<Integer> sampleColumns(Sheet sheet, int headerRow) {
        // marker row is the first row at/after headerRow carrying the sample numbers across columns
        for (int r = headerRow; r <= headerRow + 2 && r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            List<Integer> cols = new ArrayList<>();
            for (int c = 2; c < row.getLastCellNum(); c++) {
                String v = PoiCells.string(row.getCell(c));
                if (v == null) continue;
                if (SAMPLE_MARKER.matcher(v.trim()).matches()) cols.add(c);
            }
            if (cols.size() >= 3) return cols;   // a real sample-marker row
        }
        throw new IllegalStateException("no sample-marker row found near header row " + headerRow);
    }

    private String lotVerdict(Sheet sheet) {
        int r0 = findRowWithColA(sheet, "phán đoán tình trạng sản phẩm");
        if (r0 < 0) r0 = findRowContaining(sheet, "phán đoán tình trạng");
        if (r0 < 0) return "OK";
        // The OK/✓/NG markers sit either on the label row (JAM/COIL) or a row just below it (TAPE).
        // Locate the OK and NG marker columns by EXACT cell text — a "contains" match would hit the
        // label itself ("...tình trạng..." contains "ng") and misclassify every passing lot as NG.
        // Then a tick at/after the NG column means NG; a tick before it (next to OK) means OK.
        Integer ngCol = null, tickCol = null;
        for (int r = r0; r <= r0 + 2 && r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String v = PoiCells.string(row.getCell(c));
                if (v == null) continue;
                if ("ng".equals(norm(v))) ngCol = c;
                if (v.contains("✓") || v.contains("✔") || v.trim().equalsIgnoreCase("v")) tickCol = c;
            }
        }
        if (tickCol == null) return "OK";
        return (ngCol != null && tickCol >= ngCol) ? "NG" : "OK";
    }

    /** The model code. For JAM/COIL it lives in the sheet title ("… MODEL MCA-15TL"); their
     *  "Tên bản vẽ" label holds the drawing name, not the model. ASSY/TAPE read the "Tên Model" label.
     *  Falls back to the label value if a JAM/COIL title is missing its MODEL token (never regress).
     *  Normalized via {@link #cleanModel}: title models drop stray internal spaces, all are upper-cased. */
    private String resolveModel(Sheet sheet, MachineLayout layout) {
        String model = null;
        boolean fromTitle = false;
        if (layout.modelFromTitle()) {
            model = modelFromTitle(sheet);
            fromTitle = model != null && !model.isBlank();
        }
        if (model == null || model.isBlank()) model = labelValue(sheet, layout.modelLabel());
        return cleanModel(model, fromTitle);
    }

    private String modelFromTitle(Sheet sheet) {
        for (int r = 0; r <= Math.min(4, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String v = PoiCells.string(row.getCell(c));
                if (v == null) continue;
                String full = Normalizer.normalize(v, Normalizer.Form.NFC).replace('\n', ' ');
                Matcher m = TITLE_MODEL.matcher(full);
                if (m.find()) return m.group(1).trim();
            }
        }
        return null;
    }

    /** Normalize a model. Title-derived models (JAM/COIL) drop ALL internal whitespace — real titles
     *  carry stray spaces inside the code ("MCA-35T( R)" → "MCA-35T(R)", "SMT 15AC" → "SMT15AC"). Label
     *  models (ASSY/TAPE) keep their spacing (TAPE "35AC PFU" stays). Every model is upper-cased so case
     *  typos ("50t", "MCA35T(r)") don't fragment one product into two. */
    static String cleanModel(String raw, boolean fromTitle) {
        if (raw == null) return null;
        String m = raw.trim();
        if (fromTitle) m = m.replaceAll("\\s+", "");
        return m.toUpperCase(Locale.ROOT);
    }

    /** SKU = "Mã ..." value; when blank, the drawing code in the sheet name (JAM leaves "Mã Bản Vẽ"
     *  empty but the code is in the sheet name, e.g. "R16A18097011(9h)"); only then the model. The
     *  sheet-name code is preferred over the model so a blank-code JAM lot shows its drawing code, not
     *  the model. TAPE's sheet name equals its model, so it still resolves to the same value. */
    static String skuOrFallback(String sku, String model, String sheetName) {
        if (sku != null && !sku.isBlank()) return cleanDrawingCode(sku);
        String fromName = skuFromSheetName(sheetName);
        if (fromName != null && !fromName.isBlank()) return fromName;
        return model != null && !model.isBlank() ? model.trim() : null;
    }

    /**
     * Normalize a "Mã Bản Vẽ" value to the drawing code proper. Factory cells append a trailing revision
     * letter and sometimes split a dash-continuation with a stray space: "DMA-6894-08 B" → "DMA-6894-08",
     * "DMA-6452 -07 A" → "DMA-6452-07". Only a SINGLE trailing letter after a space is dropped (a real
     * revision), and only a space directly before a '-' is closed up (a split code). Values without that
     * shape — e.g. TAPE's "35AC PFU" or a code ending in digits — are returned trimmed but otherwise intact.
     */
    static String cleanDrawingCode(String raw) {
        if (raw == null) return null;
        String s = raw.trim()
            .replaceAll("\\s+[A-Za-z]$", "")   // drop a trailing " B" revision (single letter only)
            .replaceAll("\\s+-", "-")          // join "DMA-6452 -07" → "DMA-6452-07"
            .trim();
        return s.isEmpty() ? raw.trim() : s;
    }

    private static String skuFromSheetName(String sheetName) {
        if (sheetName == null) return null;
        // strip a trailing "(9h)/(2)" qualifier and any bare shift token: "35AC-PFU (9h) (2)" → "35AC-PFU"
        String s = sheetName.split("\\(")[0]
            .replaceAll("(?i)\\s*(9h|13h|16h)\\s*$", "")
            .trim();
        return s.isEmpty() ? null : s;
    }

    static String labelValue(Sheet sheet, String label) {
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String v = PoiCells.string(row.getCell(c));
                if (v == null) continue;
                if (!norm(v).contains(label)) continue;
                // Require a "label : value" cell. A colon-less match (e.g. the changelog
                // "Thêm mã bản vẽ") is the label text itself, not a value — keep scanning.
                int colon = v.indexOf(':');
                if (colon < 0) continue;
                String val = v.substring(colon + 1).replaceAll("[\\s　]+", " ").trim();
                if (!val.isEmpty()) return val;
                // "label :" with the value in a SEPARATE cell to the right — the real JAM form
                // (A6 "Mã Bản Vẽ  :  ", C6 "R16A18097011"). Without this the sku fell through to the
                // sheet name, which carries typos the cell doesn't ("R16A18097011 9(16H)" → "…011 9").
                String right = firstValueRightOf(row, c);
                if (right != null) return right;
            }
        }
        return null;
    }

    /** The first non-empty cell right of {@code labelCol} on the row, or null when the next filled cell
     *  is itself a "label :" block (i.e. this label's value box is genuinely empty — don't steal the
     *  neighbouring field's text, e.g. the "Ngày Kiểm Tra :" that shares the row). */
    private static String firstValueRightOf(Row row, int labelCol) {
        for (int c = labelCol + 1; c < row.getLastCellNum(); c++) {
            String v = PoiCells.string(row.getCell(c));
            if (v == null) continue;
            String s = v.replaceAll("[\\s　]+", " ").trim();
            if (s.isEmpty()) continue;
            return s.contains(":") ? null : s;
        }
        return null;
    }

    /** The per-lot inspector name. JAM writes it in the production header ("Người đảm nhiệm"); COIL/ASSY/
     *  TAPE instead have the inspector sign the FOOTER, in the column named by
     *  {@link MachineLayout#footerInspectorLabel()} ("kiểm tra" for JAM/TAPE, "lập" for ASSY/COIL). Tries
     *  the header first, then the footer signature; null only when the workbook records neither. */
    static String operatorValue(Sheet sheet, MachineLayout layout) {
        String header = headerOperator(sheet);
        return header != null ? header : footerInspector(sheet, layout.footerInspectorLabel());
    }

    /** The header inspector label ("Người đảm nhiệm", occasionally "Người kiểm tra"), in either written
     *  form: inline after dot-leaders in one cell ("Người đảm nhiệm ……Lê……") or a bare label with the name
     *  in a cell to the RIGHT ("Người đảm nhiệm :" | … | "Hoa"). Header-only forms (JAM) resolve here. */
    private static String headerOperator(Sheet sheet) {
        for (int r = 0; r <= Math.min(12, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String raw = PoiCells.string(row.getCell(c));
                if (raw == null) continue;
                String s = Normalizer.normalize(raw, Normalizer.Form.NFC);
                Matcher m = OPERATOR_LABEL.matcher(s);
                if (!m.find()) continue;
                String inline = OPERATOR_LEADERS.matcher(s.substring(m.end())).replaceAll("").trim();
                if (!inline.isEmpty()) return inline;
                for (int cc = c + 1; cc < row.getLastCellNum(); cc++) {   // name in a cell to the right
                    String rv = PoiCells.string(row.getCell(cc));
                    if (rv != null && !rv.isBlank()) return rv.trim();
                }
            }
        }
        return null;
    }

    /** The footer signature block (COIL/ASSY/TAPE): the inspector's name sits in the cell directly BELOW
     *  the footer signature label. {@code primaryLabel} is the machine's inspector column ("kiểm tra" for
     *  JAM/TAPE, "lập" for ASSY/COIL); the other footer column is the fallback when the primary box is
     *  blank. The document-control block at the top ALSO carries "Kiểm tra"/"Lập" labels but its signers
     *  sit ABOVE the labels (constant template approvers) — reading the cell BELOW never picks them up.
     *  Scans bottom-up and stops at the first (lowest) signature row so the footer wins. */
    private static String footerInspector(Sheet sheet, String primaryLabel) {
        String fallbackLabel = "lập".equals(primaryLabel) ? "kiểm tra" : "lập";
        for (int r = sheet.getLastRowNum(); r >= 0; r--) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            Row below = sheet.getRow(r + 1);
            if (below == null) continue;
            int primaryCol = exactCol(row, primaryLabel);
            int fallbackCol = exactCol(row, fallbackLabel);
            if (primaryCol < 0 && fallbackCol < 0) continue; // not a signature row
            String name = primaryCol >= 0 ? signer(below, primaryCol) : null;  // the machine's box …
            if (name == null && fallbackCol >= 0) name = signer(below, fallbackCol);  // … else the other box
            return name;                                     // the footer row decides — don't climb higher
        }
        return null;
    }

    private static int exactCol(Row row, String needleNorm) {
        for (int c = 0; c < row.getLastCellNum(); c++)
            if (needleNorm.equals(norm(PoiCells.string(row.getCell(c))))) return c;
        return -1;
    }

    private static String signer(Row below, int c) {
        String v = PoiCells.string(below.getCell(c));
        return v != null && !v.isBlank() ? v.trim() : null;
    }

    private boolean isSectionBreak(String normColA) {
        return normColA != null && (normColA.contains("người thao tác")
            || normColA.startsWith("*") || normColA.contains("thực hiện kiểm tra"));
    }

    private int findRowWithColA(Sheet sheet, String needleNorm) {
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String v = norm(PoiCells.string(row.getCell(0)));
            if (v != null && v.equals(needleNorm)) return r;
        }
        return -1;
    }

    private int findRowContaining(Sheet sheet, String needleNorm) {
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < row.getLastCellNum(); c++) {
                String v = norm(PoiCells.string(row.getCell(c)));
                if (v != null && v.contains(needleNorm)) return r;
            }
        }
        return -1;
    }

    private int findColContaining(Row header, String needleNorm) {
        if (header == null) return -1;
        for (int c = 0; c < header.getLastCellNum(); c++) {
            String v = norm(PoiCells.string(header.getCell(c)));
            if (v != null && v.contains(needleNorm)) return c;
        }
        return -1;
    }

    private static String trim8(String s) {
        if (s == null) return null;
        s = s.trim();
        return s.length() > 8 ? s.substring(0, 8) : s;
    }

    private static String norm(String s) {
        if (s == null) return null;
        return Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT)
            .replaceAll("\\s+", " ").trim();
    }
}

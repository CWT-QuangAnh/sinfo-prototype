package com.smtv.dashboard.iqc.export;

import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.api.dto.CavitySampleDto;
import com.smtv.dashboard.iqc.api.dto.DimensionBlockDto;
import com.smtv.dashboard.iqc.api.dto.IqcLotDetailDto;
import com.smtv.dashboard.iqc.stats.SpecVerdictEvaluator;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Sheet "Dữ liệu": lot-info block + the measurement MATRIX laid out exactly as the web phiếu —
 *  one column per drawing dimension (KT{code} + name + spec header), rows grouped by CAV (merged
 *  cell per cavity) then MẪU, each value cell coloured by its per-value verdict (NG red, sát-NG
 *  orange), and a trailing "Đánh giá" glyph row (○/△/✕). Every dimension across ALL report pages
 *  ({@code block.page}) is folded into this ONE combined table — no per-page split — so the reader
 *  sees a single list; the raw chart-source numbers live on the hidden
 *  {@link com.smtv.dashboard.common.export.SpcChartDataSheetWriter}
 *  sheet instead of cluttering this one. */
public final class IqcLotDataSheetWriter {

    public static final String SHEET_NAME = "Dữ liệu";

    /** Info block occupies rows 0..9; the matrix starts below a one-row gap. */
    private static final int MATRIX_START = 11;

    /** Column widths (1/256 of a character): wide enough for lot numbers / measured values / specs. */
    private static final int GROUP_COL_WIDTH = 16 * 256;
    private static final int SEQ_COL_WIDTH = 7 * 256;
    private static final int DIM_COL_WIDTH = 15 * 256;

    private static final Map<Judgment, String> GLYPH = Map.of(
        Judgment.OK, "○", Judgment.WARN, "△", Judgment.NG, "✕");

    private IqcLotDataSheetWriter() {}

    public static void write(XSSFWorkbook wb, IqcLotDetailDto lot) {
        XSSFSheet s = wb.createSheet(SHEET_NAME);
        Styles st = new Styles(wb);
        writeInfoBlock(s, st, lot);

        boolean lotMode = "LOTNO".equalsIgnoreCase(lot.type());
        List<DimensionBlockDto> all = lot.measurementsByDimension();
        setColumnWidths(s, all.size());
        writeMatrix(s, st, all, lot, lotMode, MATRIX_START);
    }

    private static void setColumnWidths(XSSFSheet s, int dimCount) {
        s.setColumnWidth(0, GROUP_COL_WIDTH);
        s.setColumnWidth(1, SEQ_COL_WIDTH);
        for (int c = 0; c < dimCount; c++) s.setColumnWidth(2 + c, DIM_COL_WIDTH);
    }

    // ---- lot info block (rows 0..9) ------------------------------------------------------------

    private static void writeInfoBlock(XSSFSheet s, Styles st, IqcLotDetailDto lot) {
        String supplier = lot.supplierName() == null
            ? lot.supplierCode()
            : lot.supplierCode() + " — " + lot.supplierName();
        String verdict = lot.finalVerdict() != null ? lot.finalVerdict() : lot.status();
        label(s, st, 0, "BÁO CÁO KIỂM TRA IQC", null);
        label(s, st, 1, "Mã bản vẽ", lot.componentCode());
        label(s, st, 2, "Tên linh kiện", lot.partName());
        label(s, st, 3, "Nhà cung cấp", supplier);
        label(s, st, 4, "Ngày kiểm tra", lot.inspectionDate() == null ? null : lot.inspectionDate().toString());
        label(s, st, 5, "Lot NO", lot.lotNo());
        label(s, st, 6, "Số lượng lot", lot.lotQuantity() == null ? null : String.valueOf(lot.lotQuantity()));
        label(s, st, 7, "Số lượng mẫu", lot.sampleQuantity() == null ? null : String.valueOf(lot.sampleQuantity()));
        label(s, st, 8, "Kết luận", verdict);
        label(s, st, 9, "Người kiểm tra", lot.inspectorName());
    }

    private static void label(XSSFSheet s, Styles st, int rowIdx, String label, String value) {
        Row r = s.createRow(rowIdx);
        cell(r, 0, label, st.bold);
        if (value != null) cell(r, 1, value, st.plain);
    }

    // ---- the combined matrix (web parity) ------------------------------------------------------

    private static void writeMatrix(XSSFSheet s, Styles st, List<DimensionBlockDto> cols,
                                    IqcLotDetailDto lot, boolean lotMode, int startRow) {
        int rowIdx = startRow;

        // Header: 3 stacked rows mirroring the web <th> (code / name / spec).
        Row hCode = s.createRow(rowIdx);
        Row hName = s.createRow(rowIdx + 1);
        Row hSpec = s.createRow(rowIdx + 2);
        cell(hCode, 0, lotMode ? "LOT NO" : "CAV", st.bold);
        cell(hCode, 1, "MẪU", st.bold);
        for (int ci = 0; ci < cols.size(); ci++) {
            DimensionBlockDto b = cols.get(ci);
            int col = 2 + ci;
            cell(hCode, col, "KT" + b.dimensionCode(), st.bold);
            String name = b.dimensionName() != null ? b.dimensionName() : b.unit();
            if (name != null) cell(hName, col, name, st.sub);
            String spec = specLine(b);
            if (spec != null) cell(hSpec, col, spec, st.sub);
        }
        int firstDataRow = rowIdx + 3;

        // Row identities = union of (cav, seq, lot) across this page's dimensions, sorted cav→seq.
        List<Ident> idents = identities(cols);
        List<Map<String, CavitySampleDto>> lookups = new ArrayList<>(cols.size());
        for (DimensionBlockDto b : cols) {
            Map<String, CavitySampleDto> m = new LinkedHashMap<>();
            for (CavitySampleDto c : b.cavities()) m.put(keyOf(c), c);
            lookups.add(m);
        }

        int r = firstDataRow;
        String prevGroup = null;
        for (Ident id : idents) {
            Row row = s.createRow(r++);
            String g = groupLabel(id, lotMode, lot);
            if (!g.equals(prevGroup)) {   // label only the first row of a group; the rest are merged
                cell(row, 0, g, st.cav);
                prevGroup = g;
            }
            row.createCell(1).setCellValue(id.measureSeq());
            for (int ci = 0; ci < cols.size(); ci++) {
                DimensionBlockDto b = cols.get(ci);
                CavitySampleDto c = lookups.get(ci).get(keyOf(id));
                writeValueCell(row, 2 + ci, c, b, st);
            }
        }
        mergeGroupColumn(s, idents, firstDataRow, lotMode, lot);

        // Đánh giá footer — one glyph per dimension.
        Row foot = s.createRow(r++);
        cell(foot, 1, "Đánh giá", st.bold);
        for (int ci = 0; ci < cols.size(); ci++) {
            DimensionBlockDto b = cols.get(ci);
            Judgment j = parse(b.verdict());
            if (j != null) cell(foot, 2 + ci, GLYPH.get(j), glyphStyle(st, j));
            else cell(foot, 2 + ci, "—", st.plain);
        }
    }

    private static void writeValueCell(Row row, int col, CavitySampleDto c, DimensionBlockDto b, Styles st) {
        if (c == null) return;
        if (c.value() != null) {
            Judgment j = SpecVerdictEvaluator.evaluate(c.value(), b.toleranceMin(), b.toleranceMax());
            cell(row, col, c.value().doubleValue(), valueStyle(st, j));
        } else if (c.valueText() != null) {
            // A "min/max" cell is graded on both of its readings (web parity); other text — visual
            // "OK"/"NG" — has no numeric verdict, so the coarse pass/fail stays the only signal.
            Judgment j = SpecVerdictEvaluator.evaluateSample(null, c.valueText(), b.toleranceMin(), b.toleranceMax());
            cell(row, col, c.valueText(),
                j != null ? valueStyle(st, j) : (Boolean.FALSE.equals(c.isOk()) ? st.ng : st.plain));
        }
    }

    /** Merge the frozen group column (CAV/Lot NO) vertically per contiguous group, web rowspan parity. */
    private static void mergeGroupColumn(XSSFSheet s, List<Ident> idents, int firstDataRow,
                                         boolean lotMode, IqcLotDetailDto lot) {
        int i = 0;
        while (i < idents.size()) {
            String g = groupLabel(idents.get(i), lotMode, lot);
            int j = i + 1;
            while (j < idents.size() && groupLabel(idents.get(j), lotMode, lot).equals(g)) j++;
            if (j - i > 1) {
                s.addMergedRegion(new CellRangeAddress(firstDataRow + i, firstDataRow + j - 1, 0, 0));
            }
            i = j;
        }
    }

    // ---- identity + spec helpers ---------------------------------------------------------------

    private record Ident(int cavityNo, int measureSeq, String lotNo) {}

    private static String keyOf(CavitySampleDto c) {
        return c.cavityNo() + "#" + c.measureSeq() + "#" + (c.lotNo() == null ? "" : c.lotNo());
    }

    private static String keyOf(Ident id) {
        return id.cavityNo() + "#" + id.measureSeq() + "#" + (id.lotNo() == null ? "" : id.lotNo());
    }

    private static List<Ident> identities(List<DimensionBlockDto> cols) {
        Map<String, Ident> seen = new LinkedHashMap<>();
        for (DimensionBlockDto b : cols) {
            for (CavitySampleDto c : b.cavities()) {
                seen.putIfAbsent(keyOf(c), new Ident(c.cavityNo(), c.measureSeq(), c.lotNo()));
            }
        }
        List<Ident> out = new ArrayList<>(seen.values());
        out.sort(Comparator.comparingInt(Ident::cavityNo).thenComparingInt(Ident::measureSeq));
        return out;
    }

    private static String groupLabel(Ident id, boolean lotMode, IqcLotDetailDto lot) {
        if (lotMode) return id.lotNo() != null ? id.lotNo() : (lot.lotNo() != null ? lot.lotNo() : "—");
        return "#" + id.cavityNo();
    }

    /** "nominal ±tol" like the web (formatSpecRange), falling back to the report's raw notation. */
    private static String specLine(DimensionBlockDto b) {
        String r = formatSpecRange(b.nominal(), b.toleranceMin(), b.toleranceMax());
        if (r != null) return r;
        if (b.toleranceRaw() != null && b.nominalRaw() != null) return b.nominalRaw() + " " + b.toleranceRaw();
        return b.toleranceRaw();
    }

    private static String formatSpecRange(BigDecimal nominal, BigDecimal min, BigDecimal max) {
        if (nominal == null || min == null || max == null) return null;
        double n = nominal.doubleValue();
        double hi = max.doubleValue() - n;
        double lo = n - min.doubleValue();
        String tol = Math.abs(hi - lo) < 1e-9 ? "±" + f3(hi) : "+" + f3(hi) + " / −" + f3(lo);
        return f3(n) + " " + tol;
    }

    private static String f3(double v) {
        return String.format(Locale.US, "%.3f", v);
    }

    private static Judgment parse(String verdict) {
        if (verdict == null) return null;
        try {
            return Judgment.valueOf(verdict);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    // ---- cell writing + styles -----------------------------------------------------------------

    private static void cell(Row r, int col, String value, CellStyle st) {
        var c = r.createCell(col);
        c.setCellValue(value);
        c.setCellStyle(st);
    }

    private static void cell(Row r, int col, double value, CellStyle st) {
        var c = r.createCell(col);
        c.setCellValue(value);
        c.setCellStyle(st);
    }

    private static CellStyle valueStyle(Styles st, Judgment j) {
        if (j == Judgment.NG) return st.ng;
        if (j == Judgment.WARN) return st.warn;
        return st.plain;
    }

    private static CellStyle glyphStyle(Styles st, Judgment j) {
        if (j == Judgment.NG) return st.ng;
        if (j == Judgment.WARN) return st.warn;
        return st.ok;
    }

    /** Cached cell styles (POI caps the workbook style count, so create each once). */
    private static final class Styles {
        final CellStyle plain;
        final CellStyle bold;
        final CellStyle sub;
        final CellStyle cav;
        final CellStyle ng;
        final CellStyle warn;
        final CellStyle ok;

        Styles(XSSFWorkbook wb) {
            plain = wb.createCellStyle();
            bold = boldStyle(wb, null);
            sub = plainColored(wb, IndexedColors.GREY_50_PERCENT.getIndex());
            cav = boldStyle(wb, IndexedColors.BLUE.getIndex());
            ng = boldStyle(wb, IndexedColors.RED.getIndex());
            warn = boldStyle(wb, IndexedColors.ORANGE.getIndex());
            ok = boldStyle(wb, IndexedColors.GREEN.getIndex());
        }

        private static CellStyle boldStyle(XSSFWorkbook wb, Short color) {
            var f = wb.createFont();
            f.setBold(true);
            if (color != null) f.setColor(color);
            var s = wb.createCellStyle();
            s.setFont(f);
            return s;
        }

        private static CellStyle plainColored(XSSFWorkbook wb, short color) {
            var f = wb.createFont();
            f.setColor(color);
            var s = wb.createCellStyle();
            s.setFont(f);
            return s;
        }
    }
}

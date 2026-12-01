package com.smtv.dashboard.common.export;

import com.smtv.dashboard.etl.validate.Judgment;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.text.DecimalFormat;
import java.util.ArrayList;
import java.util.List;

/** Hidden helper sheet holding the numeric source ranges the native XDDF charts reference.
 *
 * <p>Kept OFF the customer-facing "Dữ liệu" sheet so that sheet reads as a clean web-style matrix,
 * and the whole helper sheet is hidden so the recipient never sees the raw bins. The chart series
 * point at real cells here; the chart writer additionally sets {@code plotVisOnly=false} so neither
 * the sheet being hidden nor any zero-height row can blank the plot (the bug where charts rendered
 * as empty frames — Excel does not plot hidden cells by default). */
public final class SpcChartDataSheetWriter {

    public static final String SHEET_NAME = "_chart_data";
    public static final int COL_BIN_LABEL = 0;
    public static final int COL_BIN_COUNT = 1;
    public static final int COL_SEQ = 2;
    public static final int COL_VALUE = 3;
    public static final int COL_USL = 4;
    public static final int COL_LSL = 5;
    public static final int COL_NOMINAL = 6;
    /** Value ONLY at NG rows / WARN rows (blank elsewhere) → null-gapped overlay series so the run
     *  chart can MARK those samples red / orange-triangle without recolouring the whole line. */
    public static final int COL_NG = 7;
    public static final int COL_WARN = 8;
    /** Value where a flagged cavity/lot's joining LINE is tinted (its whole adjacent run, not just the
     *  flagged sample) → gapped overlay series that recolours those segments red / orange. In
     *  {@code perPointFlags} mode the orange column holds every flagged reading (NG too), the red one
     *  only NG readings. */
    public static final int COL_NG_LINE = 9;
    public static final int COL_WARN_LINE = 10;
    /** Per-lot Cpk history: the lot label + its Cpk, plus the two constant capability thresholds drawn
     *  as dashed reference lines (mirroring the web Cpk-over-time chart). */
    public static final int COL_CPK_LABEL = 11;
    public static final int COL_CPK = 12;
    public static final int COL_CPK_WARN = 13;
    public static final int COL_CPK_GOOD = 14;

    /** Capability thresholds drawn on the Cpk chart — same values the web chart marks (cpkTrend.ts). */
    public static final double CPK_WARN_AT = 1.33;
    public static final double CPK_GOOD_AT = 1.67;

    private static final DecimalFormat BIN_FMT = new DecimalFormat("0.####");

    private SpcChartDataSheetWriter() {}

    /** Writes each dimension's bins + value run + constant spec columns as contiguous row ranges,
     *  hides the sheet, and returns where each range landed so the chart writer can reference it. */
    public static List<DimensionAppendix> write(XSSFWorkbook wb, List<DimensionChartData> charts) {
        XSSFSheet s = wb.createSheet(SHEET_NAME);
        List<DimensionAppendix> out = new ArrayList<>(charts.size());
        int rowIdx = 0;
        for (DimensionChartData d : charts) {
            int first = rowIdx;
            int rows = Math.max(Math.max(d.bins().size(), d.values().size()), d.cpkHistory().size());
            for (int i = 0; i < rows; i++) {
                Row r = s.createRow(rowIdx++);
                if (i < d.bins().size()) {
                    r.createCell(COL_BIN_LABEL).setCellValue(
                        BIN_FMT.format(d.bins().get(i).lower()) + "–"
                            + BIN_FMT.format(d.bins().get(i).upper()));
                    r.createCell(COL_BIN_COUNT).setCellValue(d.bins().get(i).count());
                }
                if (i < d.values().size()) {
                    double v = d.values().get(i);
                    r.createCell(COL_SEQ).setCellValue(i + 1);
                    r.createCell(COL_VALUE).setCellValue(v);
                    if (d.usl() != null) r.createCell(COL_USL).setCellValue(d.usl());
                    if (d.lsl() != null) r.createCell(COL_LSL).setCellValue(d.lsl());
                    if (d.nominal() != null) r.createCell(COL_NOMINAL).setCellValue(d.nominal());
                    Judgment j = i < d.verdicts().size() ? d.verdicts().get(i) : null;
                    if (j == Judgment.NG) r.createCell(COL_NG).setCellValue(v);
                    else if (j == Judgment.WARN) r.createCell(COL_WARN).setCellValue(v);
                    Judgment lj = i < d.lineVerdicts().size() ? d.lineVerdicts().get(i) : null;
                    if (d.perPointFlags()) {
                        // Excel joins only adjacent non-blank cells, so "tint a segment only when both
                        // neighbours are flagged" falls out of the gaps: orange carries every flagged
                        // reading, red only the NG ones and is drawn on top, so NG–NG reads red and
                        // NG–Sát NG reads orange (the milder end) — as the web pane does.
                        if (lj == Judgment.NG || lj == Judgment.WARN) r.createCell(COL_WARN_LINE).setCellValue(v);
                        if (lj == Judgment.NG) r.createCell(COL_NG_LINE).setCellValue(v);
                    } else if (lj == Judgment.NG) r.createCell(COL_NG_LINE).setCellValue(v);
                    else if (lj == Judgment.WARN) r.createCell(COL_WARN_LINE).setCellValue(v);
                }
                if (i < d.cpkHistory().size()) {
                    CpkPoint p = d.cpkHistory().get(i);
                    r.createCell(COL_CPK_LABEL).setCellValue(p.label());
                    // A lot with no capability (constant series) leaves the cell BLANK, never 0 — the
                    // chart gaps it rather than drawing a dive to the axis it never measured.
                    if (p.cpk() != null) r.createCell(COL_CPK).setCellValue(p.cpk());
                    r.createCell(COL_CPK_WARN).setCellValue(CPK_WARN_AT);
                    r.createCell(COL_CPK_GOOD).setCellValue(CPK_GOOD_AT);
                }
            }
            out.add(new DimensionAppendix(d, first, first + d.bins().size() - 1,
                first, first + d.values().size() - 1,
                first, first + d.cpkHistory().size() - 1));
            rowIdx++;   // blank spacer row between dimensions
        }
        wb.setSheetHidden(wb.getSheetIndex(s), true);
        return out;
    }
}

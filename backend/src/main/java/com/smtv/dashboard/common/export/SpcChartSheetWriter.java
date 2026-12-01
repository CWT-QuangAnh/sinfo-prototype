package com.smtv.dashboard.common.export;

import com.smtv.dashboard.etl.validate.Judgment;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xddf.usermodel.PresetLineDash;
import org.apache.poi.xddf.usermodel.XDDFColor;
import org.apache.poi.xddf.usermodel.XDDFLineProperties;
import org.apache.poi.xddf.usermodel.XDDFPresetLineDash;
import org.apache.poi.xddf.usermodel.XDDFShapeProperties;
import org.apache.poi.xddf.usermodel.XDDFSolidFillProperties;
import org.apache.poi.xddf.usermodel.chart.AxisCrossBetween;
import org.apache.poi.xddf.usermodel.chart.AxisPosition;
import org.apache.poi.xddf.usermodel.chart.BarDirection;
import org.apache.poi.xddf.usermodel.chart.ChartTypes;
import org.apache.poi.xddf.usermodel.chart.MarkerStyle;
import org.apache.poi.xddf.usermodel.chart.XDDFBarChartData;
import org.apache.poi.xddf.usermodel.chart.XDDFCategoryAxis;
import org.apache.poi.xddf.usermodel.chart.XDDFDataSource;
import org.apache.poi.xddf.usermodel.chart.XDDFDataSourcesFactory;
import org.apache.poi.xddf.usermodel.chart.XDDFLineChartData;
import org.apache.poi.xddf.usermodel.chart.XDDFNumericalDataSource;
import org.apache.poi.xddf.usermodel.chart.XDDFValueAxis;
import org.apache.poi.xssf.usermodel.XSSFChart;
import org.apache.poi.xssf.usermodel.XSSFClientAnchor;
import org.apache.poi.xssf.usermodel.XSSFDrawing;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.openxmlformats.schemas.drawingml.x2006.chart.CTChart;

import java.util.List;

import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_BIN_COUNT;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_BIN_LABEL;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_CPK;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_CPK_GOOD;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_CPK_LABEL;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_CPK_WARN;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_LSL;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_NG;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_NG_LINE;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_NOMINAL;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_SEQ;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_USL;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_VALUE;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_WARN;
import static com.smtv.dashboard.common.export.SpcChartDataSheetWriter.COL_WARN_LINE;

/** Sheet "Biểu đồ": per charted dimension, one grid row with up to three NATIVE Excel charts (XDDF) —
 *  a histogram bar chart, a run/line chart, and (when the dimension has at least two lots carrying a
 *  capability figure) a per-lot Cpk chart to the right of the run chart. The run chart carries the measured line plus constant
 *  USL / LSL / Nominal spec lines and two null-gapped overlay series that mark the NG samples (red)
 *  and sát-NG samples (orange triangles), mirroring the web SPC pane. The run chart is deliberately
 *  wide so the "Thứ tự đo" axis can show many sample ticks. Data comes from the hidden
 *  {@link SpcChartDataSheetWriter} sheet.
 *
 *  <p>XDDF limitation (accepted in the spec): the histogram carries no vertical spec-line overlay —
 *  a native bar chart cannot place a marker at an arbitrary x; the spec is on the run chart + table. */
public final class SpcChartSheetWriter {

    public static final String SHEET_NAME = "Biểu đồ";
    private static final int ROWS_PER_CHART = 16;
    private static final int GRID_STRIDE = ROWS_PER_CHART + 1;

    // Left → right: histogram, the run chart (still the widest — its x-axis carries the most ticks),
    // then the per-lot Cpk chart when the dimension has a history to trend.
    private static final int HIST_COL_FROM = 0;
    private static final int HIST_COL_TO = 9;
    private static final int RUN_COL_FROM = 10;
    private static final int RUN_COL_TO = 22;
    private static final int CPK_COL_FROM = 23;
    private static final int CPK_COL_TO = 32;

    // Series colours (RGB), matching the web SPC pane.
    private static final int[] BLUE = {56, 132, 210};
    private static final int[] ORANGE = {245, 158, 11};
    private static final int[] RED = {220, 38, 38};
    private static final int[] SPEC_RED = {219, 68, 55};
    private static final int[] GREEN = {34, 160, 90};

    // The measured line is drawn heavier than the dashed USL/LSL/Nominal reference lines.
    private static final double MEASURED_WIDTH = 2.0;
    private static final double SPEC_WIDTH = 1.0;

    private SpcChartSheetWriter() {}

    public static void write(XSSFWorkbook wb, List<DimensionAppendix> appendices) {
        XSSFSheet sheet = wb.createSheet(SHEET_NAME);
        XSSFSheet data = wb.getSheet(SpcChartDataSheetWriter.SHEET_NAME);
        XSSFDrawing drawing = sheet.createDrawingPatriarch();
        for (int i = 0; i < appendices.size(); i++) {
            int top = i * GRID_STRIDE;
            histogram(drawing, data, appendices.get(i), top);
            runChart(drawing, data, appendices.get(i), top);
            if (appendices.get(i).hasCpkChart()) cpkChart(drawing, data, appendices.get(i), top);
        }
    }

    private static void histogram(XSSFDrawing drawing, XSSFSheet data, DimensionAppendix a, int top) {
        XSSFChart chart = newChart(drawing, HIST_COL_FROM, top, HIST_COL_TO,
            title(a.dim()) + " — Histogram");

        XDDFCategoryAxis cat = chart.createCategoryAxis(AxisPosition.BOTTOM);
        XDDFValueAxis val = chart.createValueAxis(AxisPosition.LEFT);
        val.setTitle("Tần suất");
        // POI defaults the value axis to cross MID-category, which centres the first/last bar on the
        // plot edges so they render at half width. "between" gives every bar an equal-width band.
        val.setCrossBetween(AxisCrossBetween.BETWEEN);

        XDDFDataSource<String> labels = XDDFDataSourcesFactory.fromStringCellRange(data,
            new CellRangeAddress(a.binFirstRow(), a.binLastRow(), COL_BIN_LABEL, COL_BIN_LABEL));
        XDDFNumericalDataSource<Double> counts = XDDFDataSourcesFactory.fromNumericCellRange(data,
            new CellRangeAddress(a.binFirstRow(), a.binLastRow(), COL_BIN_COUNT, COL_BIN_COUNT));

        XDDFBarChartData bar = (XDDFBarChartData) chart.createData(ChartTypes.BAR, cat, val);
        bar.setBarDirection(BarDirection.COL);
        bar.setVaryColors(false);   // otherwise Excel auto-colours each bar differently
        XDDFBarChartData.Series s = (XDDFBarChartData.Series) bar.addSeries(labels, counts);
        s.setTitle("Tần suất", null);
        fill(s, BLUE);              // all bars the one blue
        chart.plot(bar);
    }

    private static void runChart(XSSFDrawing drawing, XSSFSheet data, DimensionAppendix a, int top) {
        XSSFChart chart = newChart(drawing, RUN_COL_FROM, top, RUN_COL_TO,
            title(a.dim()) + " — Giá trị đo");

        XDDFCategoryAxis cat = chart.createCategoryAxis(AxisPosition.BOTTOM);
        cat.setTitle("Thứ tự đo");
        XDDFValueAxis val = chart.createValueAxis(AxisPosition.LEFT);
        if (a.dim().unit() != null) val.setTitle(a.dim().unit());

        XDDFDataSource<Double> seq = XDDFDataSourcesFactory.fromNumericCellRange(data,
            new CellRangeAddress(a.valFirstRow(), a.valLastRow(), COL_SEQ, COL_SEQ));
        XDDFLineChartData line = (XDDFLineChartData) chart.createData(ChartTypes.LINE, cat, val);

        // The measured blue line first, then the per-cavity tinted line runs beneath the markers.
        // Per-point mode (IQC) leaves OK readings bare: only flagged readings get a marker.
        boolean perPoint = a.dim().perPointFlags();
        colour(addSeries(line, data, a, seq, COL_VALUE, "Giá trị",
            perPoint ? MarkerStyle.NONE : MarkerStyle.CIRCLE), BLUE, MEASURED_WIDTH, false);
        // Tinted joining lines (markerless): per lot/item a flagged run recolours its whole adjacent run;
        // per point (IQC) only segments whose two endpoints are both flagged are recoloured.
        if (hasLine(a, Judgment.WARN) || (perPoint && hasLine(a, Judgment.NG))) {
            colour(addSeries(line, data, a, seq, COL_WARN_LINE, "Sát NG (đường)", MarkerStyle.NONE), ORANGE, MEASURED_WIDTH, false);
        }
        if (hasLine(a, Judgment.NG)) {
            colour(addSeries(line, data, a, seq, COL_NG_LINE, "NG (đường)", MarkerStyle.NONE), RED, MEASURED_WIDTH, false);
        }
        // Per-sample markers on top mark the individual flagged readings (△ sát-NG; NG ■ in per-point
        // mode as on the web pane, ✕ otherwise).
        if (has(a, Judgment.WARN)) {
            colour(addSeries(line, data, a, seq, COL_WARN, "Sát NG", MarkerStyle.TRIANGLE), ORANGE, MEASURED_WIDTH, false);
        }
        if (has(a, Judgment.NG)) {
            colour(addSeries(line, data, a, seq, COL_NG, "NG",
                perPoint ? MarkerStyle.SQUARE : MarkerStyle.X), RED, MEASURED_WIDTH, false);
        }
        // Constant spec lines: USL/LSL red, Nominal green — thinner than the measured line and DASHED
        // so they read as reference lines, mirroring the web SPC pane. Drawn only when they exist.
        if (a.dim().usl() != null) {
            colour(addSeries(line, data, a, seq, COL_USL, "USL", MarkerStyle.NONE), SPEC_RED, SPEC_WIDTH, true);
        }
        if (a.dim().lsl() != null) {
            colour(addSeries(line, data, a, seq, COL_LSL, "LSL", MarkerStyle.NONE), SPEC_RED, SPEC_WIDTH, true);
        }
        if (a.dim().nominal() != null) {
            colour(addSeries(line, data, a, seq, COL_NOMINAL, "Nominal", MarkerStyle.NONE), GREEN, SPEC_WIDTH, true);
        }
        chart.plot(line);
    }

    /** Per-lot capability trend for this dimension: one point per lot from the exported lot backwards
     *  (oldest → newest, labelled by inspection date), with the 1.33 / 1.67 capability thresholds as
     *  dashed reference lines — the Excel counterpart of the web Cpk-over-time chart. Lots with no
     *  capability are omitted upstream; a blank that still reaches a cell gaps (dispBlanksAs=gap). */
    private static void cpkChart(XSSFDrawing drawing, XSSFSheet data, DimensionAppendix a, int top) {
        XSSFChart chart = newChart(drawing, CPK_COL_FROM, top, CPK_COL_TO,
            title(a.dim()) + " — Cpk theo lô");

        XDDFCategoryAxis cat = chart.createCategoryAxis(AxisPosition.BOTTOM);
        cat.setTitle("Lô");
        XDDFValueAxis val = chart.createValueAxis(AxisPosition.LEFT);
        val.setTitle("Cpk");

        XDDFDataSource<String> labels = XDDFDataSourcesFactory.fromStringCellRange(data,
            new CellRangeAddress(a.cpkFirstRow(), a.cpkLastRow(), COL_CPK_LABEL, COL_CPK_LABEL));
        XDDFLineChartData line = (XDDFLineChartData) chart.createData(ChartTypes.LINE, cat, val);
        colour(cpkSeries(line, data, a, labels, COL_CPK, "Cpk", MarkerStyle.CIRCLE),
            BLUE, MEASURED_WIDTH, false);
        colour(cpkSeries(line, data, a, labels, COL_CPK_WARN, "Đạt (1.33)", MarkerStyle.NONE),
            ORANGE, SPEC_WIDTH, true);
        colour(cpkSeries(line, data, a, labels, COL_CPK_GOOD, "Tốt (1.67)", MarkerStyle.NONE),
            GREEN, SPEC_WIDTH, true);
        chart.plot(line);
    }

    private static XDDFLineChartData.Series cpkSeries(XDDFLineChartData line, XSSFSheet data,
                                                      DimensionAppendix a, XDDFDataSource<String> labels,
                                                      int col, String title, MarkerStyle marker) {
        XDDFNumericalDataSource<Double> values = XDDFDataSourcesFactory.fromNumericCellRange(data,
            new CellRangeAddress(a.cpkFirstRow(), a.cpkLastRow(), col, col));
        XDDFLineChartData.Series s = (XDDFLineChartData.Series) line.addSeries(labels, values);
        s.setTitle(title, null);
        s.setSmooth(false);
        s.setMarkerStyle(marker);
        return s;
    }

    /** Chart caption: IQC dimensions always carry a KT code, OQC inspection items never do — those
     *  fall back to the item name so the caption still identifies the row it came from. */
    private static String title(DimensionChartData d) {
        if (d.dimensionCode() != null && !d.dimensionCode().isBlank()) return "KT" + d.dimensionCode();
        return d.dimensionName() != null ? d.dimensionName() : "—";
    }

    private static XSSFChart newChart(XSSFDrawing drawing, int colFrom, int top, int colTo, String title) {
        XSSFClientAnchor anchor = drawing.createAnchor(0, 0, 0, 0,
            colFrom, top, colTo, top + ROWS_PER_CHART);
        XSSFChart chart = drawing.createChart(anchor);
        plotHiddenCellsToo(chart);
        gapEmptyCells(chart);
        chart.setTitleText(title);
        chart.setTitleOverlay(false);
        return chart;
    }

    /** The NG / sát-NG overlays only carry a value at their own samples (blank elsewhere). Without
     *  this, Excel plots those blanks as ZERO and draws the overlay diving to the axis; "gap" leaves
     *  them empty so the overlay shows only markers at the samples it flags. */
    private static void gapEmptyCells(XSSFChart chart) {
        CTChart ct = chart.getCTChart();
        (ct.isSetDispBlanksAs() ? ct.getDispBlanksAs() : ct.addNewDispBlanksAs())
            .setVal(org.openxmlformats.schemas.drawingml.x2006.chart.STDispBlanksAs.GAP);
    }

    private static boolean has(DimensionAppendix a, Judgment j) {
        return a.dim().verdicts().stream().anyMatch(v -> v == j);
    }

    private static boolean hasLine(DimensionAppendix a, Judgment j) {
        return a.dim().lineVerdicts().stream().anyMatch(v -> v == j);
    }

    /** Excel does not plot data in hidden rows/columns/sheets by default (plotVisOnly=true), which
     *  left every chart an empty frame — the source ranges live on the hidden {@code _chart_data}
     *  sheet. Clearing the flag makes the series render regardless of the source's visibility. */
    private static void plotHiddenCellsToo(XSSFChart chart) {
        CTChart ct = chart.getCTChart();
        (ct.isSetPlotVisOnly() ? ct.getPlotVisOnly() : ct.addNewPlotVisOnly()).setVal(false);
    }

    private static XDDFLineChartData.Series addSeries(XDDFLineChartData line, XSSFSheet data,
                                                      DimensionAppendix a, XDDFDataSource<Double> seq,
                                                      int col, String title, MarkerStyle marker) {
        XDDFNumericalDataSource<Double> values = XDDFDataSourcesFactory.fromNumericCellRange(data,
            new CellRangeAddress(a.valFirstRow(), a.valLastRow(), col, col));
        XDDFLineChartData.Series s = (XDDFLineChartData.Series) line.addSeries(seq, values);
        s.setTitle(title, null);
        s.setSmooth(false);
        s.setMarkerStyle(marker);
        return s;
    }

    /** Colours the series line (markers inherit the colour). Excel does not expose per-point marker
     *  fill via the high-level API, so the null-gapped overlay series is coloured whole.
     *  NOTE: {@code XDDFColor.from(int,int,int)} emits scRGB (0–100000 scale) which renders near-black
     *  for 0–255 values — the byte[] overload emits the correct sRGB hex. */
    /** Solid-fills a bar series so every column shares one colour (Excel otherwise varies them). */
    private static void fill(XDDFBarChartData.Series s, int[] rgb) {
        XDDFColor color = XDDFColor.from(new byte[] {(byte) rgb[0], (byte) rgb[1], (byte) rgb[2]});
        XDDFShapeProperties sp = new XDDFShapeProperties();
        sp.setFillProperties(new XDDFSolidFillProperties(color));
        s.setShapeProperties(sp);
    }

    private static void colour(XDDFLineChartData.Series s, int[] rgb, Double widthPt, boolean dashed) {
        XDDFColor color = XDDFColor.from(new byte[] {(byte) rgb[0], (byte) rgb[1], (byte) rgb[2]});
        XDDFLineProperties lp = new XDDFLineProperties(new XDDFSolidFillProperties(color));
        if (widthPt != null) lp.setWidth(widthPt);
        if (dashed) lp.setPresetDash(new XDDFPresetLineDash(PresetLineDash.DASH));
        XDDFShapeProperties sp = new XDDFShapeProperties();
        sp.setLineProperties(lp);
        s.setShapeProperties(sp);
    }
}

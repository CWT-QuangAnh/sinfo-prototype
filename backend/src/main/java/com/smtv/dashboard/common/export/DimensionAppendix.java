package com.smtv.dashboard.common.export;

/** Where one dimension's chart-source ranges landed on the data sheet (0-based rows).
 *  Bins occupy COL_BIN_LABEL/COL_BIN_COUNT over [binFirstRow, binLastRow]; the value run +
 *  constant spec lines occupy COL_SEQ..COL_LSL over [valFirstRow, valLastRow]; the per-lot Cpk
 *  history occupies COL_CPK_LABEL..COL_CPK_GOOD over [cpkFirstRow, cpkLastRow]. */
public record DimensionAppendix(
    DimensionChartData dim,
    int binFirstRow,
    int binLastRow,
    int valFirstRow,
    int valLastRow,
    int cpkFirstRow,
    int cpkLastRow
) {
    /** A Cpk chart is drawn only when at least two lots actually HAVE a capability figure — a single
     *  point (or a history of nothing but N/A lots) charts nothing a reader can trend. */
    public boolean hasCpkChart() {
        return dim.cpkHistory().stream().filter(p -> p.cpk() != null).count() >= 2;
    }
}

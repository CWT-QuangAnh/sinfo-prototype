package com.smtv.dashboard.ipqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;

/** Locates the per-dimension "phán định" column on a row=dimension sheet (JAM/COIL/ASSY/TAPE): a single
 *  column to the right of the sample block holding ONE verdict glyph per judged row (○ / △ / ×), blank on
 *  the rows the factory did not judge. The July workbooks leave it UNLABELLED, so the only thing to anchor
 *  on is its content — hence the two structural gates below.
 *
 *  <p>The column must be <em>purely</em> glyphs: at least two rows carry a recognised verdict and NO row
 *  carries anything else. That is what separates it from the neighbouring "Phương Pháp" column (all text)
 *  and the LSL/USL columns (all numbers). Both gates matter — a column of readings that happens to hold an
 *  "o" would otherwise fabricate verdicts for real dimensions, and a lone stray tick would do the same off
 *  a single cell.
 *
 *  <p>Returns -1 when the sheet has no such column (every pre-July file). The caller must then leave every
 *  dimension's verdict null: no column means the factory judged no dimension, so warn_count stays 0.
 *
 *  <p>NOTE: PIN/WELD are row=lot sheets whose verdicts form a numbered GRID across columns — they use
 *  {@link IpqcVerdictGrid} instead. Reading a grid with this locator (or vice versa) is a transposed read. */
public final class IpqcVerdictColumn {
    private IpqcVerdictColumn() {}

    /** @param headerRow the STT header row; data rows start below it
     *  @param afterCol  the last sample column — the verdict column is strictly to its right
     *  @param endRow    the last data row (inclusive), i.e. the row before the footer/section break
     *  @return the 0-based verdict column, or -1 when the sheet has none */
    public static int locate(Sheet sheet, int headerRow, int afterCol, int endRow) {
        int best = -1, bestHits = 0;
        int lastCol = maxCol(sheet, headerRow, endRow);
        for (int c = afterCol + 1; c <= lastCol; c++) {
            int hits = 0;
            boolean pure = true;
            for (int r = headerRow + 1; r <= endRow && pure; r++) {
                Row row = sheet.getRow(r);
                if (row == null) continue;
                String cell = PoiCells.string(row.getCell(c));
                if (cell == null || cell.isBlank()) continue;
                if (IpqcResultValues.verdictGlyph(cell) != null) hits++;
                else pure = false;                       // a number/word → this is a data column
            }
            if (pure && hits >= 2 && hits > bestHits) { best = c; bestHits = hits; }
        }
        return best;
    }

    private static int maxCol(Sheet sheet, int headerRow, int endRow) {
        int max = -1;
        for (int r = headerRow; r <= endRow; r++) {
            Row row = sheet.getRow(r);
            if (row != null) max = Math.max(max, row.getLastCellNum() - 1);
        }
        return max;
    }
}

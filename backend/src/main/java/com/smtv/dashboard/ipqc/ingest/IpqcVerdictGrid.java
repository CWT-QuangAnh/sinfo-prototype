package com.smtv.dashboard.ipqc.ingest;

import com.smtv.dashboard.iqc.ingest.excel.PoiCells;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;

import java.util.ArrayList;
import java.util.List;

/** Locates the per-dimension "phán định" verdict grid on a row=lot measurement sheet (PIN, WELD): one
 *  column per measured dimension, placed strictly to the right of the meta block ({@code afterCol} = the
 *  overall Phán định / Người kiểm tra columns). Column i judges dimension i. Purely structural — it never
 *  anchors on a label, so the single overall verdict column can't be mistaken for the grid. Returns an
 *  empty array when the sheet has no grid (pre-July files), which must leave every dimension unjudged.
 *
 *  <p>The factory writes the grid in two ways, so there are two locators:
 *  <ol>
 *    <li><b>Numbered</b> (PIN): a run of consecutive integers 1,2,3,… heads the columns. Self-describing,
 *        so it is accepted on its own. A run of length 1 is rejected — a lone stray "1" right of the meta
 *        block is far more likely a count cell than a grid (no real single-dimension sheet exists; if one
 *        appears, prefer anchoring on the "phán định" label over relaxing this).</li>
 *    <li><b>Unnumbered</b> (WELD, from July 2026): bare columns of ○/×/△ with NO header at all. Nothing
 *        ties them to the dimensions except their WIDTH, so the run is accepted only when it is glyph-only
 *        (blank on unjudged rows, never a number or a word) AND exactly {@code dimCount} columns wide. A
 *        mismatched width means the column→dimension mapping is unknown; reporting no grid is right, since
 *        a shifted read would pin each verdict on the wrong dimension.</li>
 *  </ol>
 *
 *  <p>NOTE: JAM/COIL/ASSY/TAPE are row=dimension sheets whose verdicts live in ONE column read per row —
 *  they use {@link IpqcVerdictColumn}. Crossing the two is a transposed read. */
public final class IpqcVerdictGrid {
    private IpqcVerdictGrid() {}

    private static final int[] NONE = new int[0];

    /** @param afterCol  the last meta column — the grid is strictly to its right
     *  @param dimCount  the sheet's measured-dimension count, which an unnumbered run must match */
    public static int[] columns(Sheet sheet, int headerRow, int afterCol, int dimCount) {
        int[] numbered = numberedRun(sheet, headerRow, afterCol);
        return numbered.length > 0 ? numbered : glyphRun(sheet, headerRow, afterCol, dimCount);
    }

    /** A run of 1,2,3,… on the header row or below it within the header block (real PIN sheets put the
     *  label on the header row but the numbers 5–7 rows down), in columns right of {@code afterCol}. */
    private static int[] numberedRun(Sheet sheet, int headerRow, int afterCol) {
        for (int r = headerRow; r <= headerRow + 7; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            List<Integer> run = new ArrayList<>();
            int expected = 1;
            int last = row.getLastCellNum();
            for (int c = Math.max(afterCol + 1, 0); c < last; c++) {
                Integer n = intAt(row.getCell(c));
                if (n != null && n == expected) {
                    run.add(c);
                    expected++;
                } else if (!run.isEmpty()) {
                    break;                    // run ended
                }
            }
            if (run.size() >= 2) return toArray(run);
        }
        return NONE;
    }

    /** The first run of adjacent glyph-only columns right of {@code afterCol}; accepted only at exactly
     *  {@code dimCount} wide. */
    private static int[] glyphRun(Sheet sheet, int headerRow, int afterCol, int dimCount) {
        if (dimCount <= 0) return NONE;
        List<Integer> run = new ArrayList<>();
        for (int c = Math.max(afterCol + 1, 0); c <= lastCol(sheet, headerRow); c++) {
            if (glyphOnly(sheet, headerRow, c)) run.add(c);
            else if (!run.isEmpty()) break;
        }
        return run.size() == dimCount ? toArray(run) : NONE;
    }

    /** True when every non-blank cell below the header in this column is a verdict glyph, and at least one
     *  is — the discriminator that separates a verdict column from a data/text column. */
    private static boolean glyphOnly(Sheet sheet, int headerRow, int col) {
        boolean any = false;
        for (int r = headerRow + 1; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String cell = PoiCells.string(row.getCell(col));
            if (cell == null || cell.isBlank()) continue;
            if (IpqcResultValues.verdictGlyph(cell) == null) return false;
            any = true;
        }
        return any;
    }

    private static int lastCol(Sheet sheet, int headerRow) {
        int max = -1;
        for (int r = headerRow; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row != null) max = Math.max(max, row.getLastCellNum() - 1);
        }
        return max;
    }

    private static int[] toArray(List<Integer> run) {
        return run.stream().mapToInt(Integer::intValue).toArray();
    }

    private static Integer intAt(Cell cell) {
        if (cell == null) return null;
        String s = PoiCells.string(cell);
        if (s == null || s.isBlank()) return null;
        try {
            double d = Double.parseDouble(s.trim());
            if (d != Math.rint(d)) return null;   // "1.5" is not a grid header
            return (int) d;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

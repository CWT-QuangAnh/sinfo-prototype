package com.smtv.dashboard.ipqc.export;

import com.smtv.dashboard.ipqc.api.dto.IpqcItemDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotDetailDto;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Sheet "Dữ liệu": lot-info block + the IPQC inspection table as ONE unified layout covering all six
 *  machines — the superset of the web's SheetRows / SheetPin / SheetWeld, which differ only in the
 *  columns they omit. Columns: STT / HẠNG MỤC / TIÊU CHUẨN / DỤNG CỤ / ĐÁNH GIÁ then one column per
 *  reading. Verdict glyphs and cell colours come from the workbook's own phán định and the web's
 *  binary out-of-spec rule — nothing here re-grades a reading. */
public final class IpqcLotDataSheetWriter {

    public static final String SHEET_NAME = "Dữ liệu";
    /** Info block occupies rows 0..10; the table header sits here after a one-row gap. */
    public static final int MATRIX_START = 12;

    private static final int FIXED_COLS = 5;   // STT, HẠNG MỤC, TIÊU CHUẨN, DỤNG CỤ, ĐÁNH GIÁ
    private static final String DASH = "—";

    private IpqcLotDataSheetWriter() {}

    public static void write(XSSFWorkbook wb, IpqcLotDetailDto lot) {
        XSSFSheet s = wb.createSheet(SHEET_NAME);
        Styles st = new Styles(wb);
        IpqcMachineInfo machine = IpqcMachineInfo.of(lot.machine());
        writeInfoBlock(s, st, lot, machine);
        int reads = readingColumns(machine, lot.items());
        writeTable(s, st, lot.items(), reads);
        sizeColumns(s, reads);
    }

    /** Port of the web sheetUtils.fitReads: the machine's on-screen width, widened to the longest
     *  item so a COIL row of 14 readings is never truncated. */
    static int readingColumns(IpqcMachineInfo machine, List<IpqcItemDto> items) {
        int max = machine.defaultReads();
        for (IpqcItemDto it : items) max = Math.max(max, it.readings().size());
        return max;
    }

    private static void writeInfoBlock(XSSFSheet s, Styles st, IpqcLotDetailDto lot,
                                       IpqcMachineInfo machine) {
        label(s, st, 0, "BÁO CÁO KIỂM TRA IPQC — " + machine.name(), null);
        // "Mã quản lý" identifies the form template, a property of the machine — lots rarely transcribe
        // it, so the machine's own value is the right fallback and a transcribed one still wins.
        label(s, st, 1, "Mã quản lý", or(lot.formCode(), machine.form()));
        // "Số máy" is per-lot, not per-machine: it says which of the several 05x/06x/09x machines ran
        // this phiếu. Only the workbook header knows, so a blank one dashes rather than borrowing the
        // machine's usual number, which would name a machine the phiếu never did.
        label(s, st, 2, "Số máy", or(lot.machineNo(), DASH));
        label(s, st, 3, "Mã bản vẽ", or(lot.sku(), DASH));
        label(s, st, 4, "Model", or(lot.model(), DASH));
        // IpqcLotDetailDto carries one date only; the web header shows it for both fields too.
        label(s, st, 5, "Ngày SX", or(date(lot.inspectionDate()), DASH));
        label(s, st, 6, "Ca/giờ SX", or(lot.shift(), DASH));
        label(s, st, 7, "Người thao tác", or(lot.operator(), DASH));
        label(s, st, 8, "Ngày kiểm tra", or(date(lot.inspectionDate()), DASH));
        label(s, st, 9, "Người xác nhận", or(lot.confirmedBy(), DASH));
        label(s, st, 10, "Kết luận", or(lot.verdict(), DASH));
    }

    private static void writeTable(XSSFSheet s, Styles st, List<IpqcItemDto> items, int reads) {
        Row h = s.createRow(MATRIX_START);
        cell(h, 0, "STT", st.bold);
        cell(h, 1, "HẠNG MỤC", st.bold);
        cell(h, 2, "TIÊU CHUẨN", st.bold);
        cell(h, 3, "DỤNG CỤ", st.bold);
        cell(h, 4, "ĐÁNH GIÁ", st.bold);
        for (int i = 0; i < reads; i++) cell(h, FIXED_COLS + i, String.valueOf(i + 1), st.bold);

        int r = MATRIX_START + 1;
        for (IpqcItemDto it : items) {
            Row row = s.createRow(r++);
            cell(row, 0, it.stt() != null ? it.stt() : "", st.muted);
            cell(row, 1, itemLabel(it), st.plain);
            cell(row, 2, standard(it), st.plain);
            cell(row, 3, it.tool() != null ? it.tool() : DASH, st.muted);
            writeVerdictCell(row, it, st);
            writeReadingCells(row, it, reads, st);
        }
    }

    /** Dim rows carry the web's cyan "↗ <unit>" chip; check rows are the bare name. */
    private static String itemLabel(IpqcItemDto it) {
        if (!"dim".equals(it.type())) return it.name();
        return it.unit() != null ? it.name() + " ↗ " + it.unit() : it.name() + " ↗";
    }

    /** Port of the web sheetUtils.stdWindow: prefer the numeric window, else the raw sheet text. The
     *  IPQC dimension NAME already carries the tolerance, so the window keeps this column from just
     *  repeating the HẠNG MỤC cell. */
    private static String standard(IpqcItemDto it) {
        if (it.lsl() != null && it.usl() != null) {
            String w = plain(it.lsl()) + " ~ " + plain(it.usl());
            return it.unit() != null ? w + " " + it.unit() : w;
        }
        return it.stdText() != null ? it.stdText() : DASH;
    }

    /** Port of the web sheetUtils.verdictBadge. The glyph is transcribed from the source workbook's
     *  phán định grid — this method never inspects a reading. */
    private static void writeVerdictCell(Row row, IpqcItemDto it, Styles st) {
        if ("OK".equals(it.verdict()))   { cell(row, 4, "○", st.ok);   return; }
        if ("WARN".equals(it.verdict())) { cell(row, 4, "△", st.warn); return; }
        if ("NG".equals(it.verdict()))   { cell(row, 4, "✕", st.ng);   return; }
        cell(row, 4, DASH, st.muted);
    }

    private static void writeReadingCells(Row row, IpqcItemDto it, int reads, Styles st) {
        boolean isCheck = !"dim".equals(it.type());
        int decimals = decimals(it.nominal());
        for (int i = 0; i < reads; i++) {
            int col = FIXED_COLS + i;
            if (isCheck) {
                // Check items store no measurements; the web hardcodes the ○ pass mark across the
                // row, so the export mirrors that rather than inventing data.
                cell(row, col, "○", st.ok);
                continue;
            }
            BigDecimal v = i < it.readings().size() ? it.readings().get(i) : null;
            if (v == null) { cell(row, col, DASH, st.muted); continue; }
            cell(row, col, v.doubleValue(), st.numeric(decimals, outOfSpec(v, it.lsl(), it.usl())));
        }
    }

    /** Port of the web sheetUtils.isOutOfSpec: a null bound is unbounded on that side. */
    static boolean outOfSpec(BigDecimal v, BigDecimal lsl, BigDecimal usl) {
        return (lsl != null && v.compareTo(lsl) < 0) || (usl != null && v.compareTo(usl) > 0);
    }

    /** Port of the web sheetUtils.decimals: |nominal| < 10 → 3dp, < 100 → 2dp, else 1dp. */
    static int decimals(BigDecimal nominal) {
        double abs = nominal == null ? 0 : Math.abs(nominal.doubleValue());
        if (abs < 10) return 3;
        if (abs < 100) return 2;
        return 1;
    }

    private static String plain(BigDecimal v) { return v.stripTrailingZeros().toPlainString(); }

    /** Info-block cells are never left empty: an empty row reads as a lost field, a dash as "not
     *  recorded". Blank (not just null) counts as absent — the parsers write "" for an empty cell. */
    private static String or(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    private static String date(LocalDate d) { return d == null ? null : d.toString(); }

    private static void sizeColumns(XSSFSheet s, int reads) {
        s.setColumnWidth(0, 1600);
        s.setColumnWidth(1, 11000);
        s.setColumnWidth(2, 6000);
        s.setColumnWidth(3, 5000);
        s.setColumnWidth(4, 2600);
        for (int i = 0; i < reads; i++) s.setColumnWidth(FIXED_COLS + i, 3000);
    }

    private static void label(XSSFSheet s, Styles st, int rowIdx, String label, String value) {
        Row r = s.createRow(rowIdx);
        cell(r, 0, label, st.bold);
        if (value != null) cell(r, 1, value, st.plain);
    }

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

    private static final class Styles {
        final CellStyle plain, bold, muted, ng, warn, ok;
        /** Numeric styles pre-created per (precision, out-of-spec) so readings keep the web's
         *  trailing zeros without minting a style per row — Excel caps a workbook at 64k styles. */
        private final CellStyle[] num = new CellStyle[3];
        private final CellStyle[] numNg = new CellStyle[3];

        Styles(XSSFWorkbook wb) {
            plain = wb.createCellStyle();
            bold = bold(wb, null);
            muted = colored(wb, IndexedColors.GREY_50_PERCENT.getIndex());
            ng = bold(wb, IndexedColors.RED.getIndex());
            warn = bold(wb, IndexedColors.ORANGE.getIndex());
            ok = bold(wb, IndexedColors.GREEN.getIndex());
            String[] formats = {"0.000", "0.00", "0.0"};
            for (int i = 0; i < 3; i++) {
                num[i] = wb.createCellStyle();
                num[i].setDataFormat(wb.createDataFormat().getFormat(formats[i]));
                numNg[i] = bold(wb, IndexedColors.RED.getIndex());
                numNg[i].setDataFormat(wb.createDataFormat().getFormat(formats[i]));
            }
        }

        /** @param decimals 3, 2 or 1 — the web's per-nominal precision. */
        CellStyle numeric(int decimals, boolean bad) {
            int i = Math.max(0, Math.min(2, 3 - decimals));
            return bad ? numNg[i] : num[i];
        }

        private static CellStyle bold(XSSFWorkbook wb, Short color) {
            var f = wb.createFont();
            f.setBold(true);
            if (color != null) f.setColor(color);
            var s = wb.createCellStyle();
            s.setFont(f);
            return s;
        }

        private static CellStyle colored(XSSFWorkbook wb, short color) {
            var f = wb.createFont();
            f.setColor(color);
            var s = wb.createCellStyle();
            s.setFont(f);
            return s;
        }
    }
}

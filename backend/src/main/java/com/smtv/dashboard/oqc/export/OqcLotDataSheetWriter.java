package com.smtv.dashboard.oqc.export;

import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.oqc.api.dto.OqcInspectionItemDto;
import com.smtv.dashboard.oqc.api.dto.OqcLotDetailDto;
import com.smtv.dashboard.oqc.api.dto.OqcSampleDto;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Sheet "Dữ liệu": lot-info block + the OQC inspection table laid out exactly as the web phiếu
 *  (OqcInspectionSheet.tsx) — one row per item, columns NO / NHÓM / HẠNG MỤC / QUY CÁCH / PHƯƠNG PHÁP
 *  then one column per measured sample (NO.1..NO.n, the sorted union of every measureSeq — an OQC lot
 *  merged from multiple sheets can carry more than the web's 5). NHÓM is merged vertically over
 *  consecutive items sharing a group; each sample cell is coloured by the inspector's verdict (else
 *  numeric isOk / else classified text), matching the web. */
public final class OqcLotDataSheetWriter {

    public static final String SHEET_NAME = "Dữ liệu";
    /** Info block occupies rows 0..11; the table header sits here after a one-row gap. */
    public static final int MATRIX_START = 13;

    private static final int FIXED_COLS = 5;   // NO, NHÓM, HẠNG MỤC, SPEC, PHƯƠNG PHÁP
    private static final String DASH = "—";

    private OqcLotDataSheetWriter() {}

    public static void write(XSSFWorkbook wb, OqcLotDetailDto lot) {
        XSSFSheet s = wb.createSheet(SHEET_NAME);
        Styles st = new Styles(wb);
        writeInfoBlock(s, st, lot);
        writeTable(s, st, lot.inspectionItems());
        sizeColumns(s, lot.inspectionItems());
    }

    private static void writeInfoBlock(XSSFSheet s, Styles st, OqcLotDetailDto lot) {
        label(s, st, 0, "BÁO CÁO KIỂM TRA OQC", null);
        label(s, st, 1, "Model", lot.modelNo());
        label(s, st, 2, "Mã linh kiện", lot.componentCode());
        label(s, st, 3, "Mã linh kiện KH", lot.customerPartNo());
        label(s, st, 4, "Tên linh kiện", lot.partName());
        label(s, st, 5, "Khách hàng", lot.customerCode());
        label(s, st, 6, "Lot NO", lot.lotNo());
        label(s, st, 7, "Ngày kiểm tra", lot.inspectionDate() == null ? null : lot.inspectionDate().toString());
        label(s, st, 8, "Số lượng", lot.quantityTotal() == null ? null : String.valueOf(lot.quantityTotal()));
        label(s, st, 9, "Người kiểm tra", lot.inspectorName());
        label(s, st, 10, "Người duyệt", lot.approverName());
        label(s, st, 11, "Kết luận", lot.status());
    }

    private static void writeTable(XSSFSheet s, Styles st, List<OqcInspectionItemDto> items) {
        List<Integer> seqs = sampleSeqs(items);

        Row h = s.createRow(MATRIX_START);
        cell(h, 0, "NO", st.bold);
        cell(h, 1, "NHÓM", st.bold);
        cell(h, 2, "HẠNG MỤC (INS.ITEM)", st.bold);
        cell(h, 3, "QUY CÁCH (SPEC)", st.bold);
        cell(h, 4, "PHƯƠNG PHÁP", st.bold);
        for (int i = 0; i < seqs.size(); i++) cell(h, FIXED_COLS + i, "NO." + seqs.get(i), st.bold);

        int r = MATRIX_START + 1;
        for (OqcInspectionItemDto it : items) {
            Row row = s.createRow(r++);
            cell(row, 0, it.seq(), st.seq);
            cell(row, 1, it.groupName() != null ? it.groupName() : DASH,
                it.groupName() != null ? st.group : st.muted);
            boolean isDim = "DIM".equals(it.itemType()) && it.drawingDimId() != null;
            cell(row, 2, isDim ? it.itemName() + " ↗" : it.itemName(), st.plain);
            cell(row, 3, it.specRaw() != null ? it.specRaw() : DASH, st.plain);
            cell(row, 4, it.method() != null ? it.method() : DASH, st.muted);

            Map<Integer, OqcSampleDto> bySeq = new LinkedHashMap<>();
            for (OqcSampleDto sm : it.samples()) bySeq.putIfAbsent(sm.measureSeq(), sm);
            for (int i = 0; i < seqs.size(); i++) {
                writeSampleCell(row, FIXED_COLS + i, bySeq.get(seqs.get(i)), st);
            }
        }
        mergeGroupColumn(s, items, MATRIX_START + 1);
    }

    /** Sorted union of every measureSeq in the lot — the sample columns are driven by the data, not
     *  capped at the web's 5, so a multi-sheet lot never loses readings. */
    private static List<Integer> sampleSeqs(List<OqcInspectionItemDto> items) {
        return items.stream()
            .flatMap(it -> it.samples().stream())
            .map(OqcSampleDto::measureSeq)
            .distinct().sorted().toList();
    }

    private static void writeSampleCell(Row row, int col, OqcSampleDto s, Styles st) {
        if (s == null) {
            cell(row, col, DASH, st.muted);
            return;
        }
        if (s.value() != null) {
            Judgment j = parseVerdict(s.verdict());
            if (j == null && s.isOk() != null) j = s.isOk() ? Judgment.OK : Judgment.NG;
            cell(row, col, s.value().doubleValue(), styleFor(st, j));
        } else if (s.valueText() != null) {
            Judgment j = parseVerdict(s.verdict());
            if (j == null) j = classify(s.valueText());
            cell(row, col, s.valueText(), styleFor(st, j));
        } else {
            cell(row, col, DASH, st.muted);
        }
    }

    /** Vertical rowspan for the NHÓM column, mirroring the web's groupRuns: only runs of ≥2
     *  consecutive items sharing a non-null group merge; ungrouped rows stand alone. */
    private static void mergeGroupColumn(XSSFSheet s, List<OqcInspectionItemDto> items, int firstDataRow) {
        int i = 0;
        while (i < items.size()) {
            String g = items.get(i).groupName();
            if (g == null) { i++; continue; }
            int j = i + 1;
            while (j < items.size() && g.equals(items.get(j).groupName())) j++;
            if (j - i > 1) s.addMergedRegion(new CellRangeAddress(firstDataRow + i, firstDataRow + j - 1, 1, 1));
            i = j;
        }
    }

    private static void sizeColumns(XSSFSheet s, List<OqcInspectionItemDto> items) {
        s.setColumnWidth(0, 1600);
        s.setColumnWidth(1, 5200);
        s.setColumnWidth(2, 11000);
        s.setColumnWidth(3, 6000);
        s.setColumnWidth(4, 6000);
        int samples = sampleSeqs(items).size();
        for (int i = 0; i < samples; i++) s.setColumnWidth(FIXED_COLS + i, 3200);
    }

    /** Web classifyText port: OK/○/PASS→OK, △/▲/∆/WARN→WARN, NG/✕/×/X/FAIL→NG, else null. */
    private static Judgment classify(String s) {
        if (s == null) return null;
        String v = s.trim().toUpperCase(Locale.ROOT);
        return switch (v) {
            case "OK", "○", "PASS" -> Judgment.OK;
            case "△", "▲", "∆", "WARN" -> Judgment.WARN;
            case "NG", "✕", "×", "X", "FAIL" -> Judgment.NG;
            default -> null;
        };
    }

    private static Judgment parseVerdict(String v) {
        if (v == null) return null;
        try {
            return Judgment.valueOf(v);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static CellStyle styleFor(Styles st, Judgment j) {
        if (j == Judgment.NG) return st.ng;
        if (j == Judgment.WARN) return st.warn;
        if (j == Judgment.OK) return st.ok;
        return st.plain;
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
        final CellStyle plain, bold, muted, seq, group, ng, warn, ok;

        Styles(XSSFWorkbook wb) {
            plain = wb.createCellStyle();
            bold = bold(wb, null);
            muted = colored(wb, IndexedColors.GREY_50_PERCENT.getIndex());
            // The NO column is an ordinal, not a measurement — force "1", never "1.0".
            seq = colored(wb, IndexedColors.GREY_50_PERCENT.getIndex());
            seq.setDataFormat(wb.createDataFormat().getFormat("0"));
            group = bold(wb, IndexedColors.BLUE.getIndex());
            ng = bold(wb, IndexedColors.RED.getIndex());
            warn = bold(wb, IndexedColors.ORANGE.getIndex());
            ok = bold(wb, IndexedColors.GREEN.getIndex());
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

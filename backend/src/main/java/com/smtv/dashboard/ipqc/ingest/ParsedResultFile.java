package com.smtv.dashboard.ipqc.ingest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Layout-neutral parse result. machine + inspectionDate are filled by the ingestion service from
 *  the path (the workbook alone cannot supply them reliably). */
public final class ParsedResultFile {
    private ParsedResultFile() {}

    public record File(List<Lot> lots) {}

    /** bobinDrawingNo/pinDrawingNo are the two "Bản vẽ …" header labels of a PIN sheet, kept alongside
     *  sku: sku holds only whichever of them won (see IpqcPinParser#sku), so the phiếu header cannot
     *  tell the pair apart from it. Null on every other machine — their sheets carry no such labels.
     *  extra is free-form lot-level data (GRIND lot no, ...), null when the machine has none.
     *  Item readings may contain null entries (gaps) — their position is the reading index. */
    public record Lot(String sku, String model, String shift, String verdict, String operator,
                      String formCode, String machineNo, List<Item> items,
                      java.time.LocalDate inspectionDate, int seq,
                      String bobinDrawingNo, String pinDrawingNo,
                      java.util.Map<String, Object> extra) {

        /** For the machines whose sheets have no bobin/pin drawing labels. */
        public Lot(String sku, String model, String shift, String verdict, String operator,
                   String formCode, String machineNo, List<Item> items,
                   java.time.LocalDate inspectionDate, int seq) {
            this(sku, model, shift, verdict, operator, formCode, machineNo, items,
                inspectionDate, seq, null, null, null);
        }
    }

    public record Item(String stt, String name, String itemType, String stdText, String unit,
                       BigDecimal nominal, BigDecimal lsl, BigDecimal usl, String verdict,
                       List<BigDecimal> readings) {}
}

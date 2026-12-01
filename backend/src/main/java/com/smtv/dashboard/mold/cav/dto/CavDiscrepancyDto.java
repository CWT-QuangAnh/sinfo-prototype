package com.smtv.dashboard.mold.cav.dto;

import java.util.List;

/** Per-month, per-inspection-event "Mã thiếu CAV". {@code missingCodeCount} = distinct drawing codes
 *  (the "số mã" KPI); {@code missingEventCount} = rows. {@code frozen} = whole-month seal state. */
public record CavDiscrepancyDto(String period, boolean frozen,
                                int missingCodeCount, int missingEventCount, List<Row> rows) {

    /** One CAV-mode inspection event missing ≥1 cavity. {@code iqcLotId} = the note's key (stable across
     *  re-ingest); {@code inspectionDate} = ISO 'YYYY-MM-DD' (ngày đo); {@code missingCavs} = sorted
     *  (defined − measured-in-this-event); {@code note} = user-entered "lý do thiếu CAV" (null if none). */
    public record Row(long iqcLotId, String inspectionDate, String drawingCode, String lotNo, String partName,
                      String supplierName, String supplierCode, int totalCav, String cavRange,
                      int measuredCount, List<Integer> missingCavs, String note) {}
}

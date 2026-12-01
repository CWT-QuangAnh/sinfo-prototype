package com.smtv.dashboard.iqc.api.dto;

import java.time.LocalDate;

/** One row of the "Danh sách lô về" arrival list. */
public record IqcArrivalDto(
    int stt,
    String idLo,            // = axNumber (spec: "ID lô" shows AX NUMBER)
    LocalDate receivedAt,   // actualReceiveDate
    String componentCode,   // drawingCode
    String description,
    String supplierName,    // NCC (raw text; resolution optional)
    String supplierCode,    // NCC code resolved from supplier_id (null when unresolved)
    Integer qty,            // qtyActual ?? qtyPlan
    String quality,         // "OK" | "NG" | null  (null -> FE PENDING)
    String idNo,
    boolean linked,         // id_no matches an ingested iqc_lots.report_no
    Long iqcLotId           // PK of the matched iqc_lots row when linked, for the phiếu link
                            // (null otherwise) — /iqc/phieu/{id} resolves by PK, not report_no
) {}

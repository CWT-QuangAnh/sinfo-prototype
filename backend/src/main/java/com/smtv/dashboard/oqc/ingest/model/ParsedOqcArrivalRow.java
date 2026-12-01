package com.smtv.dashboard.oqc.ingest.model;

import java.time.LocalDate;

/** One parsed File-1 plan line. Identity is the business key
 *  {@code OQC_PLAN#lineCode#proDate#drawingNo[#proPlanNo]} built downstream — no positional index. */
public record ParsedOqcArrivalRow(
    String lineCode,
    String proPlanNo,
    String drawingNo,
    String ver,
    String model,
    String customerPartNo,
    String customerCode,
    LocalDate deliveryDate,
    LocalDate proDate,
    Long proQty,
    String ketQua
) {}

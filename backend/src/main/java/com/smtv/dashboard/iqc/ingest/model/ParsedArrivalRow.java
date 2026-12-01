package com.smtv.dashboard.iqc.ingest.model;

import java.time.LocalDate;

/** One "Lịch hàng về" row (one arriving lot line). Raw/best-effort values; resolution happens in the upserter. */
public record ParsedArrivalRow(
    int stt,
    String axNumber, String orderNo,
    String drawingCode, String drawingRev, String description,
    String supplierName,
    LocalDate issuedDate, LocalDate deliveryDate,
    LocalDate planReceiveDate, LocalDate actualReceiveDate, LocalDate requiredDate,
    Integer qtyPlan, Integer qtyActual,
    String qcConfirm, String quality, String inspectionLevel,
    String idNo, String dataExport, String note
) {}

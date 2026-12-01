package com.smtv.dashboard.btcl.ingest.model;

import java.time.LocalDate;

public record ParsedBtclRow(
    String type,            // BTCL | TTCL
    Integer stt,
    String partCode,
    String partName,
    String defectName,
    String supplierName,
    String category,        // LINH_KIEN | THIET_KE | SAN_XUAT | null
    LocalDate occurredOn,
    String lotNoRaw,
    String rateText,
    String evaluation,
    String origin,
    Integer occurrenceCount,
    Integer monthTotal,
    Integer yearTotal,
    int rowIndex) {}        // 0-based POI row index of the data row

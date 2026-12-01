package com.smtv.dashboard.oqc.api.dto;

import java.time.LocalDate;

/** Row in the OQC lots list. Mirrors OpenAPI OqcLotSummary: NO supplierCode (differs from
 *  IqcLotSummary). lineCode null until File-1 join (out of scope). warnCount = "Sát NG" items
 *  (worst per-sample glyph is △), surfaced as the list's "Sát NG" column. */
public record OqcLotSummaryDto(
    Long id,
    String lotNo,
    String componentCode,
    String customerPartNo, // nullable — customer's part number (components.drawing_no, K5)
    String lineCode,      // nullable — File 1 not in scope
    String customerCode,  // nullable — best-effort from customers master
    String customerName,  // nullable — display name (denormalized from the OQC sheet's AL2)
    LocalDate productionDate,
    LocalDate inspectionDate, // measurement date ("Ngày đo")
    LocalDate shipDate,   // nullable
    String status,
    int okCount,
    int ngCount,
    int warnCount,        // "Sát NG" — items whose worst per-sample glyph is △
    String modelNo,       // nullable — lot model ("Model")
    String partNo         // nullable — internal part code (D02MKT-001 style)
) {}

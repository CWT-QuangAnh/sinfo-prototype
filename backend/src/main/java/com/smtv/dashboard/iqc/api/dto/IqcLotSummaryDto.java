package com.smtv.dashboard.iqc.api.dto;

import java.time.Instant;
import java.time.LocalDate;

/** Row in the IQC lots list. Extends the OpenAPI baseline with {@code warnCount} (DEV-1)
 *  and {@code type} — the Cav/Lotno inspection mode (null when not yet measured). */
public record IqcLotSummaryDto(
    Long id,
    String lotNo,
    String componentCode,
    String supplierCode,
    LocalDate inspectionDate,
    String status,
    int okCount,
    int ngCount,
    int warnCount,
    Instant verifiedAt,
    String type,
    // inspector's "Đánh giá cuối cùng" checkbox ("OK"/"NG"); null → fall back to status for the badge
    String finalVerdict,
    // "Người KT" — the report's inspector name; drives the checklist column (null when the report had none)
    String inspectorName
) {}

package com.smtv.dashboard.oqc.api.dto;

/** Khối-5 OQC wall tile (OpenAPI QcSummary subset). Two sources, kept separate:
 *  okCount/ngCount come from the plan's KẾT QUẢ column (oqc_arrivals, File 1), counted per plan row
 *  by pro_date in the month; totalLots/partialCount/warnCount come from measured lots (oqc_lots, File
 *  2); plannedCount/waitingCount come from the production plan (oqc_arrivals, File 1). okPercent/ngPercent
 *  are the pass-rate over judged rows: okCount or ngCount / (okCount + ngCount), guarded to 0 when no
 *  row is judged. Consumers MUST read these returned fields, not recompute them. */
public record OqcSummaryDto(
    String month,        // "2026-05"
    int totalLots,
    int plannedCount,    // File 1 plan lines dated in the month
    int waitingCount,    // Số chờ KT = max(0, planned − (ok+ng)), cumulative month-start→today
    int okCount,
    int ngCount,
    int partialCount,
    int warnCount,       // số LÔ có ít nhất một △ (not Σ △), matching the WARN filter bucket
    double okPercent,
    double ngPercent
) {}

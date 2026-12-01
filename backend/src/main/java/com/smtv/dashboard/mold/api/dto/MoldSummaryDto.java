package com.smtv.dashboard.mold.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Block-7 wall tile + /mold KPI. totalActive = OK count, totalWarning = WARN count,
 *  totalExpired = EXPIRED count. UNTRACKED molds (film/shim, K=0) are EXCLUDED from these buckets
 *  (honest-data decision) — they appear only in the /mold list's 'Tất cả' tab.
 *  molds[] = every mold with a computable ratio, sorted ratio desc.
 *  topExpiring[] = the highest-ratio molds; estimateExpireDate is NULL (no consumption formula
 *  spec'd yet — open question K7-4, forecast deferred). */
public record MoldSummaryDto(
    int totalActive,
    int totalWarning,
    int totalExpired,
    List<MoldEntry> molds,
    List<TopExpiring> topExpiring
) {
    public record MoldEntry(String moldCode, String supplier, String supplierCode, String componentCode,
                            Long targetShots, Long currentShots, BigDecimal percent, String status) {}
    public record TopExpiring(String moldCode, BigDecimal percent, LocalDate estimateExpireDate) {}
}

package com.smtv.dashboard.claim.api.dto;

import java.math.BigDecimal;
import java.util.List;

/** Khối-1 wall tile + /claim detail KPI. Year-scoped (current server year by default).
 *  status: DAT | TOI_HAN | VUOT | null (null target → null status — FE renders no chip, '—').
 *  categories is ALWAYS the 3 canonical categories in fixed order CLAIM, QUALITY_INFO, COOPERATION
 *  (zero-filled when no rows). activeCustomers is pre-sorted: COOPERATION > QUALITY_INFO > CLAIM
 *  severity rank, then count desc, then name asc (the wall slices the first 4). */
public record ClaimSummaryDto(
    int year,
    int totalYear,
    int monthCount,
    List<CategorySummary> categories,
    List<ActiveCustomer> activeCustomers
) {
    public record CategorySummary(String category, int yearCount,
                                  String targetText, BigDecimal targetValue,
                                  String operator, String status) {}
    public record ActiveCustomer(String name, String category, int count) {}
}

package com.smtv.dashboard.ipqc.api.dto;

/**
 * The /ipqc screen's four KPI cards for ONE machine tab in ONE month.
 *
 * <p>{@code plannedCount} is the plan workbook's target for the machine ({@code ipqc_machine_plan});
 * the other three are measured-lot counts. They use the SAME buckets as
 * {@code IpqcLotRepository.search} — the cards are click-to-filter, so each number must equal the row
 * count its click produces. As there, the buckets are NOT mutually exclusive: {@code warnCount}
 * counts every lot holding a near-tolerance dimension whatever its verdict, so a passing lot with a
 * △ dimension lands in both {@code okCount} and {@code warnCount}, and the three do not sum to the
 * measured total.
 */
public record IpqcMachineSummaryDto(
        String machine,
        String month,
        int plannedCount,
        int okCount,
        int warnCount,
        int ngCount) {}

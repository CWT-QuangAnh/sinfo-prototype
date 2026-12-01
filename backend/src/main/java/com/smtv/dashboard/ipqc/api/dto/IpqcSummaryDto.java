package com.smtv.dashboard.ipqc.api.dto;

import java.util.List;

/**
 * Wall tile payload. {@code okPercent} is the PASS RATE — {@code okCount / (okCount + ngCount)}, the
 * same formula OQC's tile uses, so the shared "Mục tiêu ≥ 99.3%" target means the same thing on both.
 * Measurement progress (lots measured ÷ lots planned, from {@code ipqc_machine_plan}) is a separate
 * number and ships as {@code machines}. {@code warnCount} is NOT in the denominator — it overlaps the
 * other two (below) and would double-count.
 *
 * <p>The verdict counts follow the detail screen's "Đánh giá" buckets ({@code IpqcLotRepository.search})
 * and are therefore NOT mutually exclusive: {@code warnCount} counts every lot holding a
 * near-tolerance dimension whatever its verdict, so a passing lot with a △ dimension lands in both
 * {@code okCount} and {@code warnCount}. The three deliberately do not sum to the measured total.
 * Reusing the filter's definition is what keeps the wall and the drill-down telling the same story —
 * these are its buckets summed over every machine, where the detail list shows one machine at a time.
 */
public record IpqcSummaryDto(
        String month,
        double okPercent,
        int okCount,
        int warnCount,
        int ngCount,
        List<IpqcMachineProgressDto> machines) {}

package com.smtv.dashboard.iqc.api.dto;

/** IQC KPI summary for one month. All arrival counts are DISTINCT deduped units (dedup_key).
 *  ok/ng/partial/warn/okPercent are MEASURED-LOT counts (iqc_lots) — the /iqc detail KPI cards drill
 *  into the measured list, so they must match it. The arrival* trio is the same pass/fail split from
 *  the arrival schedule ("Chất lượng") and is what the wall tile shows; the wall's △ stays warnCount. */
public record IqcSummaryDto(
    String month,        // "2026-05"
    int plannedCount,    // KH tháng — arrivals with plan_receive_date ("Ngày nhận kế hoạch")
    int waitingCount,    // Chờ KT — plan-to-date units (required_date ≤ today) with no OK/NG yet (chưa KT + đang KT)
    int okCount,         // Đo OK — measured lots (iqc_lots), OK bucket
    int ngCount,         // Đo NG (×) — measured lots (iqc_lots), NG bucket
    int partialCount,    // Đo OK một phần (PARTIAL_OK) — measurement-derived from iqc_lots
    int warnCount,       // Cảnh báo sát NG — số LÔ có ít nhất một △ (not Σ △), matching the WARN filter bucket
    double okPercent,    // ok / (ok + ng) * 100 — pass rate over inspected units
    int arrivalOkCount,  // wall OK — plan-to-date units judged OK/NG, minus arrivalNg
    int arrivalNgCount,  // wall NG — plan-to-date units with an NG line ("Chất lượng")
    double arrivalOkPercent, // wall gauge — arrivalOk / (arrivalOk + arrivalNg) * 100
    // arrivalOk + arrivalNg + waiting = Block-06's Σplan from month start to today
    int receivedCount    // wall KẾ HOẠCH numerator — units with "Ngày thực tế nhận" in [month start, today]
) {}

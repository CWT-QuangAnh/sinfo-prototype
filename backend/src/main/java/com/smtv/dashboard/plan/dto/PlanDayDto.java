package com.smtv.dashboard.plan.dto;

/** One day of the Block-06 table (IQC + OQC plan-vs-done). statusText is a token ("OK"/"LATE")
 *  the frontend localizes — backend never localizes. iqcNote/oqcNote are the day's QC notes ("" when
 *  none), one per vertical, carried here so the day list renders its two "Ghi chú" columns without a
 *  request per row. */
public record PlanDayDto(
    String date,        // ISO "2026-06-13"
    int iqcPlan,
    int iqcDone,
    int iqcInProgress,  // "Đang Ktra" — under inspection, no verdict yet
    int oqcPlan,
    int oqcDone,
    int oqcInProgress,
    String statusTone,  // "green" (done>=plan), "yellow" (behind), "gray" (nothing planned)
    String statusText,  // "OK" | "LATE" | "NONE" (i18n token)
    String iqcNote,     // "" when the day has no IQC note
    String oqcNote      // "" when the day has no OQC note
) {}

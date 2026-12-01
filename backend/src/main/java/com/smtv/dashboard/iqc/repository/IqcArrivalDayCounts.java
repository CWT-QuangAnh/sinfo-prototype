package com.smtv.dashboard.iqc.repository;

/** One required_date's DISTINCT arrival-unit counts, on the same day + own-month basis as Block-06
 *  ("Số lô đo theo kế hoạch"). Summed over days by the wall summary so its KẾ HOẠCH numerator equals
 *  the Σplan that block shows for the same dates. */
public interface IqcArrivalDayCounts {
    long getPlanned(); // units planned for the day
    long getDone();    // units with a result ("Chất lượng" = OK or NG)
    long getNg();      // units with at least one NG line
}

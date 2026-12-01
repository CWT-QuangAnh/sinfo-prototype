package com.smtv.dashboard.iqc.repository;

/** KPI counts for the arrival schedule of one month, each a COUNT(DISTINCT dedup_key). */
public interface IqcArrivalSummaryCounts {
    long getPlanned();  // units with plan_receive_date present ("Ngày nhận kế hoạch")
    long getOk();       // units with quality = 'OK' ("Chất lượng")
    long getNg();       // units with quality = 'NG'
}

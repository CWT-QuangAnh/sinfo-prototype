package com.smtv.dashboard.plan;

/** Which vertical a Block-06 drill-down is asking about. The two are kept apart end-to-end — they
 *  read different tables ({@code iqc_arrivals} vs {@code oqc_arrivals}) and different day columns. */
public enum PlanVertical {
    IQC,
    OQC
}

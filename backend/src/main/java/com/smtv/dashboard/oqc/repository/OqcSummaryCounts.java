package com.smtv.dashboard.oqc.repository;

/** Closed interface projection for the OQC monthly summary aggregate — SELECT aliases match these getters. */
public interface OqcSummaryCounts {
    long getTotal();
    long getOk();
    long getNg();
    long getPartial();
    long getWarn();
}

package com.smtv.dashboard.iqc.repository;

/** Closed interface projection for the wall summary aggregate — SELECT aliases match these getters,
 *  so there is NO fragile Object[] unwrap (review #10). */
public interface IqcSummaryCounts {
    long getPlanned();
    long getWaiting();
    long getOk();
    long getNg();
    long getPartial();
    long getWarn();
}

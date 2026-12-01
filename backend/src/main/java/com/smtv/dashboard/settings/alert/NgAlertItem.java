package com.smtv.dashboard.settings.alert;

import java.time.LocalDate;

/** One NG row to email about + log. Built from {@link NgAlertRow} by {@link NgAlertService}.
 *
 *  <p>{@code vertical} is the label QC reads in the mail ("IQC"/"OQC"); {@code logVertical} is the
 *  {@code ng_alert_log} key, which for IQC is the arrival-scoped 'IQC_ARR' — see
 *  {@link NgAlertLogRepository#IQC_ARRIVAL_VERTICAL}. */
public record NgAlertItem(
    String vertical,      // "IQC" | "OQC" — displayed
    String logVertical,   // "IQC_ARR" | "OQC" — persisted
    Long refId,           // iqc_arrivals.id | oqc_lots.id
    String componentCode,
    String name,
    String partner,
    LocalDate inspectionDate
) { }

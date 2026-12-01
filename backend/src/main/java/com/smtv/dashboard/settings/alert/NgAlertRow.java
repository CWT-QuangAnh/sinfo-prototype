package com.smtv.dashboard.settings.alert;

import java.time.LocalDate;

/** Read-only projection of one NG row returned by the unalerted-NG JPQL queries — an IQC arrival line
 *  ("Lịch hàng về") or an OQC lot. SELECT aliases in those queries MUST match these getter property
 *  names (id, componentCode, name, partner, inspectionDate).
 *
 *  <p>{@code id} is the row's own primary key and doubles as the {@code ng_alert_log} key, so the two
 *  sources must be logged under DIFFERENT verticals — their ids share one number range. */
public interface NgAlertRow {
    Long getId();
    /** Mã linh kiện — IQC: drawing_code · OQC: part_no. */
    String getComponentCode();
    /** Tên — IQC: description · OQC: part_name. */
    String getName();
    /** NCC / KH — IQC: supplier code (raw supplier_name when unresolved) · OQC: customer code. */
    String getPartner();
    /** Ngày kiểm tra — IQC: required_date · OQC: inspection_date. */
    LocalDate getInspectionDate();
}

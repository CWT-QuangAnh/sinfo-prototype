package com.smtv.dashboard.oqc.api.dto;

/**
 * Lightweight component option for the OQC component selectors (list filter + SPC pane). Only
 * components that actually have OQC lots are returned, so the OQC dropdowns never list IQC-only
 * components (and the SPC pane defaults to a component that has OQC data → charts render).
 * {@code customerPartNo} is the customer's part number (Component.drawingNo, the parens-stripped K5
 * code) — lets the recent-measurements feed show it as the SKU sub-line, mirroring the lot list.
 * {@code partNo} is Sinfonia's internal part number (OqcLot.partNo, the K4 "PART.NO." code, e.g.
 * {@code D02MKT-001}) — the code operators recognise, shown as the label in the mã-linh-kiện selectors.
 */
public record OqcComponentOptionDto(Long id, String code, String nameVi, String customerPartNo,
                                    String partNo) {}

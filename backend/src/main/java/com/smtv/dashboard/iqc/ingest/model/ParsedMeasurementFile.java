package com.smtv.dashboard.iqc.ingest.model;

import java.time.LocalDate;
import java.util.List;

/** Everything one measurement workbook (one VN page set) yields. */
public record ParsedMeasurementFile(
    String supplierName,     // H3
    String drawingCode,      // H4 (component code)
    String rev,              // W4
    String reportNo,         // AT1 "NO." report serial, e.g. "2026.03.112"
    LocalDate inspectionDate,// H7 (d.M.yyyy)
    List<String> lotNos,     // G16 split on comma
    MeasurementMode mode,    // CAV vs LOTNO
    List<ParsedDimension> dimensions,
    List<ParsedMeasurement> measurements,
    // --- header parity fields (phiếu-đo detail) ---
    String partName,         // AK4
    Long lotQuantity,        // AV3
    Integer sampleQuantity,  // AX7
    String aql,              // V7
    String inspectionLevel,  // AD7 (Cấp độ)
    String inspectionAdjustment, // AL7 (Mức kiểm / Điều chỉnh) — often blank
    String roomTemperature,  // I23
    String rohs,             // AA23 — often blank
    String inspectorName,    // AW18 (Người KT)
    String approverName,     // AK18 (Phê duyệt)
    String confirmerName,    // AQ18 (Xác nhận)
    // --- authoritative embedded defect log (rows 8–14) ---
    List<ParsedDefect> defects,
    // count of overflow VN continuation sheets present but NOT parsed (G2 honest-notice signal)
    int overflowSheetCount,
    // inspector's "Đánh giá cuối cùng" checkbox: "OK"/"NG", or null when absent/unreadable
    String finalVerdict,
    // "Phân biệt" row-5 checkbox: ticked classification label (e.g. "Nới lỏng"), or null when none ticked
    String distinction
) {
    /** Copy with the inspection date filled in — used when H7 is blank and the date is derived from
     *  the file path. */
    public ParsedMeasurementFile withInspectionDate(LocalDate date) {
        return new ParsedMeasurementFile(supplierName, drawingCode, rev, reportNo, date, lotNos, mode,
            dimensions, measurements, partName, lotQuantity, sampleQuantity, aql, inspectionLevel,
            inspectionAdjustment, roomTemperature, rohs, inspectorName, approverName, confirmerName,
            defects, overflowSheetCount, finalVerdict, distinction);
    }
}

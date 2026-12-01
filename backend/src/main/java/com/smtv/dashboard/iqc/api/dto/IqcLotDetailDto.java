package com.smtv.dashboard.iqc.api.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record IqcLotDetailDto(
    Long id,
    Long componentId,      // lets the frontend call /iqc/trend for this lot's dimensions (DEV-5)
    String lotNo,
    String reportNo,           // AT1 — the mockup's "NO." serial
    String componentCode,
    String supplierCode,
    String supplierName,   // NCC display name resolved from the supplier master; null when unresolved
    LocalDate inspectionDate,
    String status,
    // inspector's "Đánh giá cuối cùng" checkbox ("OK"/"NG"); null → fall back to status for the badge
    String finalVerdict,
    // Cav/Lotno inspection mode — drives the matrix grouping axis (Lot NO vs cavity). Mirrors the
    // list's `type`; without it the detail matrix wrongly falls back to a "#0" cavity layout.
    String type,
    int okCount,
    int ngCount,
    int warnCount,
    Instant verifiedAt,
    String inspectedByEmpCode,
    String verifiedByUserName,
    String sourceFilePath,
    Instant importedAt,
    // --- phiếu-đo header parity ---
    String rev,
    String partName,
    Long lotQuantity,
    Integer sampleQuantity,
    String aql,
    String inspectionLevel,
    String inspectionAdjustment,
    // "Ngày hàng về" — actual_receive_date bridged from iqc_arrivals by EITHER (drawing_code = this lot's
    // component code AND supplier_id AND required_date = inspection_date) OR (id_no = this lot's report_no);
    // null when neither bridge matches or goods have not arrived yet. iqc_lots has no arrival-date column.
    LocalDate arrivalReceiveDate,
    // "Phân biệt" classification ticked on the report (e.g. "Nới lỏng"); null when none ticked
    String distinction,
    String roomTemperature,
    String rohs,
    String inspectorName,
    String approverName,
    String confirmerName,
    List<String> lotNos,
    List<DimensionBlockDto> measurementsByDimension,
    // --- authoritative embedded defect log (G1) ---
    List<DefectDto> defects,
    // count of overflow continuation sheets present but not shown in the matrix (G2 honest notice)
    int overflowSheetCount
) {}

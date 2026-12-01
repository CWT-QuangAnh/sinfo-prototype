package com.smtv.dashboard.oqc.ingest.model;

import java.time.LocalDate;
import java.util.List;

/** Everything one OQC "Data xuất hàng" workbook (one lot) yields. */
public record ParsedOqcFile(
    String modelNo,          // A4 (normalized)
    String partNo,           // K4 customer code
    String partName,         // AA4
    String drawingCode,      // K5 (parens stripped) — components.drawing_no lookup key
    String customerName,     // AL2
    String lotNo,            // O7 (yyMMdd string)
    LocalDate productionDate,// derived from lotNo
    LocalDate inspectionDate,// AC7
    LocalDate shipDate,      // AC10 (null when blank)
    Long quantityTotal,      // O10
    String overallJudgment,  // A8 ("OK"/"NG"/null)
    boolean inProgress,      // true when any sheet holds the "đang kiểm tra" marker → force PENDING
    String inspectorName,    // AX8
    String approverName,     // AQ8
    List<ParsedOqcDimension> dimensions,
    List<ParsedOqcSample> samples
) {}

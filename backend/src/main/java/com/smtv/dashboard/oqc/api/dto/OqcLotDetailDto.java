package com.smtv.dashboard.oqc.api.dto;

import java.time.LocalDate;
import java.util.List;

/** OqcLotSummary + the per-lot File-2 inspection snapshot (OpenAPI OqcLotDetail). */
public record OqcLotDetailDto(
    Long id,
    String lotNo,
    String componentCode,
    String lineCode,
    String customerCode,
    LocalDate productionDate,
    LocalDate shipDate,
    String status,
    int okCount,
    int ngCount,
    int warnCount,   // "Sát NG" — items whose worst per-sample glyph is △ (WARN)
    // --- detail extras ---
    Long componentId,        // lets the frontend call /oqc/trend for this lot's dimensions
    LocalDate inspectionDate,
    Long quantityTotal,
    String modelNo,
    String partName,
    String partNo,
    String customerPartNo,   // customer's part number (components.drawing_no, K5)
    String customerName,
    String inspectorName,
    String approverName,
    String sourceFilePath,
    List<OqcInspectionItemDto> inspectionItems
) {}

package com.smtv.dashboard.iqc.initialeval.api.dto;

import java.time.LocalDate;

public record InitialEvalSummaryDto(
        Long id,
        String supplierName,
        String supplierCode,
        String drawingNo,
        String partName,
        String rev,
        LocalDate inspectionDate,
        String overallVerdict) {}

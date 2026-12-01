package com.smtv.dashboard.iqc.initialeval.api.dto;

import java.time.LocalDate;
import java.util.List;

public record InitialEvalDetailDto(
        Long id,
        String supplierName,
        String supplierCode,
        String drawingNo,
        String partName,
        String rev,
        LocalDate inspectionDate,
        String overallVerdict,
        String classification,
        String productionMethod,
        String measureTemp,
        String inspector,
        String approver,
        List<EvalItemDto> items) {}

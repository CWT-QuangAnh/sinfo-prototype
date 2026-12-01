package com.smtv.dashboard.iqc.initialeval.ingest.model;

import java.time.LocalDate;
import java.util.List;

/** Everything the FORM sheet of one 新規部品検査成績書 workbook yields. */
public record ParsedInitialEval(
        String supplierName,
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
        List<ParsedEvalItem> items
) {}

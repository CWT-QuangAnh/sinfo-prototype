package com.smtv.dashboard.iqc.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** One row of the wall "5 kích thước mới nhất" feed — numeric only (§4.3). */
public record RecentDimensionDto(
    Long iqcLotId,           // for the "Thao tác" → /iqc/phieu/{id} link (resolves via GET /iqc/lots/{id})
    String dimensionCode,
    String dimensionName,    // "Mục" sub-label (e.g. "Vị trí") for the "#code · name" cell, may be null
    String unit,             // drawing-dimension unit (e.g. "mm") for the Kích thước filter label, may be null
    String componentCode,
    Long componentId,        // numeric PK — feeds the SPC deep-link (spcComponent), may be null
    String supplierCode,     // NCC — supplier code from the lot, may be null
    String lotNo,
    BigDecimal value,        // latest numeric sample for this (lot, dimension)
    BigDecimal nominal,      // spec nominal — feeds the "nominal ±tol" range line, may be null
    BigDecimal toleranceMin, // absolute LSL bound (not an offset), may be null
    BigDecimal toleranceMax, // absolute USL bound (not an offset), may be null
    String verdictSymbol,    // ○/△/× from the sheet, may be null
    LocalDate inspectionDate
) {}

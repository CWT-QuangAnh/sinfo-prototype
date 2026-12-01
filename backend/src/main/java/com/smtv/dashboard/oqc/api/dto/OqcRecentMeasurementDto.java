package com.smtv.dashboard.oqc.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** One row of the OQC "Đo mới nhất" live feed — numeric samples only, de-duped per (lot, dimension). */
public record OqcRecentMeasurementDto(
    Long oqcLotId,           // for the "Thao tác" → /oqc/phieu/{id} link (resolves via GET /oqc/lots/{id})
    Long componentId,        // for the SPC deep-link (spcComponent) — the lot's component PK
    Long drawingDimId,       // for the SPC deep-link (spcDim) — this measurement's drawing dimension PK
    String dimensionCode,
    String componentCode,
    String customerCode,
    String lotNo,
    BigDecimal value,        // latest numeric sample for this (lot, dimension)
    BigDecimal nominal,      // spec nominal — feeds the "nominal ±tol" range line, may be null
    BigDecimal toleranceMin, // absolute LSL bound (not an offset), may be null
    BigDecimal toleranceMax, // absolute USL bound (not an offset), may be null
    String verdictSymbol,    // ○/△/× from the lot's sheet item, may be null
    LocalDate inspectionDate
) {}

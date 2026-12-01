package com.smtv.dashboard.mold.api.dto;

import java.math.BigDecimal;

/** One /mold list row. 'shot' fields actually carry PCS values (K = SHOTS × CAV) — the mockup labels
 *  them "Shot" but the unit is PCS; FE renders 'Còn' as targetShots − currentShots. */
public record MoldRowDto(
    Long id, Integer stt, String drawingCode, String partName, String supplierName, String supplierCode,
    String model, Integer cavCount, String randCavText, Long currentShots, Long targetShots,
    BigDecimal percent, String status, String statusText, String assetNo, String partType) {}

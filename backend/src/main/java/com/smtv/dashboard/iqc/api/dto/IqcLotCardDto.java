package com.smtv.dashboard.iqc.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * One wall IQC "mã NPL đang đo" card: a recently-measured (lot, dimension) pair enriched with the
 * ordered value series that backs the sparkline + tolerance band. {@code lsl}/{@code usl} are the
 * dimension's ABSOLUTE bounds (toleranceMin/toleranceMax — compared directly, not offsets), so the
 * frontend band needs no nominal arithmetic. {@code status} is the ingest-computed verdict lowered
 * to the wall's ok/warn/ng vocabulary. {@code dimensionCode} is the drawing "Vị trí" position
 * (Excel row 25, e.g. "17") — the wall renders it as the "#item" prefix; {@code dimensionName}
 * ("Mục", may be null) is the friendly characteristic label shown beside it.
 */
public record IqcLotCardDto(
    String componentCode,
    String partName,
    String supplierCode,
    LocalDate inspectionDate,
    String dimensionCode,
    String dimensionName,
    BigDecimal nominal,
    BigDecimal lsl,
    BigDecimal usl,
    String unit,
    List<BigDecimal> values,
    String status,
    Long componentId,
    Long iqcLotId
) {}

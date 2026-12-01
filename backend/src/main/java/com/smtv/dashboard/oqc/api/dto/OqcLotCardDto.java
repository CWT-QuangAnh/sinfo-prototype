package com.smtv.dashboard.oqc.api.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * One wall OQC "mã đang đo" card: a recently-measured (lot, dimension) pair enriched with the
 * ordered value series that backs the sparkline + tolerance band. Mirrors {@code IqcLotCardDto},
 * but OQC lots carry a {@code customerCode} (not a supplier) and the per-item verdict lives on the
 * inspection item (OqcLotItem), so there is no per-(lot, dimension) result table to read.
 * {@code lsl}/{@code usl} are the dimension's ABSOLUTE bounds (toleranceMin/toleranceMax), so the
 * frontend band needs no nominal arithmetic. {@code status} is the ingest verdict lowered to the
 * wall's ok/warn/ng vocabulary. {@code dimensionCode} is the drawing "Vị trí" code; {@code
 * dimensionName} is the friendly inspection-item label shown beside it. {@code groupName} is the
 * sheet's group label ("Phần cắt D"), null when ungrouped — it is what tells two same-named items
 * apart, so the wall row prefixes the dimension with it.
 */
public record OqcLotCardDto(
    String componentCode,
    String lotNo,
    String partName,
    String customerCode,
    String customerName,
    String dimensionCode,
    String groupName,
    String dimensionName,
    BigDecimal nominal,
    BigDecimal lsl,
    BigDecimal usl,
    String unit,
    List<BigDecimal> values,
    String status,
    Long componentId,
    Long dimensionId
) {}

package com.smtv.dashboard.mold.api.dto;

import java.math.BigDecimal;
import java.util.List;

/** Usage history for ONE retired mold: header stats from the retired-log row + the ordered monthly
 *  series. 'shot'/'pcs' fields carry PCS values (the workbook labels them ショット but the unit is PCS). */
public record MoldUsageHistoryDto(
    Long id, String drawingCode, String partName, String supplierName, String supplierCode, String model,
    String assetNo, Integer cavCount, Long receivedPcs, Long pcsCap, Long shotsCap,
    BigDecimal usageRatio, String status, String statusText,
    List<MoldUsagePointDto> points) {}

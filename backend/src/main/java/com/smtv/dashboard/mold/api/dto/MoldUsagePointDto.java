package com.smtv.dashboard.mold.api.dto;

import java.math.BigDecimal;

/** One usage-history point. month is null for the FY2016 annual column. cumulativeRatio is a fraction
 *  (0.6010 = 60.10%) and may exceed 1.0 (used past rated life). */
public record MoldUsagePointDto(int year, Integer month, Long deliveredPcs, BigDecimal cumulativeRatio) {}

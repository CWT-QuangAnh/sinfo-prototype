package com.smtv.dashboard.mold.ingest.model;

import java.math.BigDecimal;

/** One cell-pair of the retired sheet's monthly usage grid: the TOP row's delivered pcs and the
 *  BOTTOM row's cumulative %-of-lifespan, for one period. {@code periodMonth} is null for an ANNUAL
 *  column (the lone FY2016 column has a year but no month). {@code cumulativeRatio} is a fraction
 *  (0.6010 = 60.10%) and MAY exceed 1.0 when the mold was used past its rated life — never clamped. */
public record MoldUsagePoint(
    int periodYear,
    Integer periodMonth,
    Long deliveredPcs,
    BigDecimal cumulativeRatio) {}

package com.smtv.dashboard.iqc.maintenance.dto;

import java.math.BigDecimal;

public record ToleranceMismatchDto(Long drawingDimId, String dimensionCode,
                                   BigDecimal fileMin, BigDecimal fileMax,
                                   BigDecimal masterMin, BigDecimal masterMax,
                                   long affectedLots) {}

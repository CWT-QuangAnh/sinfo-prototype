package com.smtv.dashboard.iqc.initialeval.api.dto;

import java.math.BigDecimal;
import java.util.List;

public record EvalCavityDto(
        String cavityLabel,
        Integer cavityNo,
        List<BigDecimal> samples,
        String verdictSymbol) {}

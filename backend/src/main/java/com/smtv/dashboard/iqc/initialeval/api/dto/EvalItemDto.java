package com.smtv.dashboard.iqc.initialeval.api.dto;

import java.util.List;

public record EvalItemDto(
        Integer no,
        String specNominal,
        String toleranceRaw,
        String tool,
        String specUpper,
        String specLower,
        String limitUpper,
        String limitLower,
        List<EvalCavityDto> cavities) {}

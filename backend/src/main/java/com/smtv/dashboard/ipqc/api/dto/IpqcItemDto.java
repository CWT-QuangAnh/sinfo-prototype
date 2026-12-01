package com.smtv.dashboard.ipqc.api.dto;

import java.math.BigDecimal;
import java.util.List;

public record IpqcItemDto(
        Long id,
        int ordinal,
        String stt,
        String name,
        String type,
        String stdText,
        String tool,
        String unit,
        BigDecimal nominal,
        BigDecimal lsl,
        BigDecimal usl,
        String verdict,
        List<BigDecimal> readings) {
}

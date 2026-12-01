package com.smtv.dashboard.iqc.api.dto;

import java.math.BigDecimal;
import java.util.List;

/** All samples + spec + sheet verdict for one drawing dimension within a lot. */
public record DimensionBlockDto(
    Long drawingDimId,     // PK — lets the frontend call /spc and /trend for this dimension (review #1)
    String dimensionCode,
    BigDecimal nominal,
    String nominalRaw,     // drawing value verbatim — the only nominal for negative-allowance callouts
                           // ("8.568 -0.03/-0.15"), whose parsed nominal is null (ck_drawing_tolerance)
    BigDecimal toleranceMin,
    BigDecimal toleranceMax,
    String unit,
    String dimensionName,  // "Mục" row, e.g. "Chiều rộng" — the matrix column sub-label (parity)
    String toleranceRaw,   // human notation "±0.03" / "+0.02/-0.03" — the log spec format (parity)
    String verdict,        // sheet ○/△/× → OK/WARN/NG (authoritative)
    String verdictSymbol,  // original glyph
    int page,              // 1-based matrix page (position-set group) — FE renders one table per page
    List<CavitySampleDto> cavities
) {}

package com.smtv.dashboard.oqc.api.dto;

import java.math.BigDecimal;

/** One raw OQC sample. cavityNo is always 0 (OQC has no cavity). isOk is computed from the tolerance
 *  window for numeric samples, null (N/A) for non-numeric ones. verdict is the inspector's per-sample
 *  ○/△/✕ glyph (OK|WARN|NG) read verbatim from the sheet — authoritative, preferred over isOk for
 *  coloring; null when the sheet carries no glyph for that sample. */
public record OqcSampleDto(
    int cavityNo,
    int measureSeq,
    BigDecimal value,
    String valueText,
    Boolean isOk,
    String verdict
) {}

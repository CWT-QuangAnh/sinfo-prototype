package com.smtv.dashboard.oqc.ingest.model;

import java.math.BigDecimal;

/** One parsed sample cell (AK/AO/AS/AW/BA). Exactly one of value (numeric) / valueText (text) is set.
 *  {@code row} is the 0-based POI source row — it disambiguates samples (and keeps the measurement
 *  natural key unique + re-ingest-stable) when two inspection items share the same col-B name.
 *  {@code verdict} is the inspector's per-sample judgment glyph from the green INS.RECORD evaluation
 *  block (cols BE..BI), mapped to OK/WARN/NG; null when that cell is blank. */
public record ParsedOqcSample(
    String dimensionCode,
    int row,              // 0-based POI source row
    int measureSeq,       // 1..5
    BigDecimal value,
    String valueText,
    String verdict) {     // OK|WARN|NG|null — from the green ○/△/✕ evaluation cell

    public ParsedOqcSample {
        if ((value == null) == (valueText == null)) {
            throw new IllegalArgumentException(
                "Exactly one of value/valueText must be set (dim=" + dimensionCode + ")");
        }
    }

    public static ParsedOqcSample numeric(String code, int row, int seq, BigDecimal value, String verdict) {
        return new ParsedOqcSample(code, row, seq, value, null, verdict);
    }
    public static ParsedOqcSample text(String code, int row, int seq, String valueText) {
        return new ParsedOqcSample(code, row, seq, null, valueText, null);
    }
}

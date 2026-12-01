package com.smtv.dashboard.iqc.ingest.model;

import java.math.BigDecimal;

/** One parsed sample. Exactly one of {@code value} (numeric) / {@code valueText} (non-numeric) is set (DEV-4).
 *  No verdict — the per-dimension verdict lives on the dimension result; we never compute per-sample judgment (D-IQC-1). */
public record ParsedMeasurement(
    String dimensionCode,
    int cavityNo,        // CAV-mode: parsed from "#37" → 37. LOTNO-mode: 0 (cavity unmarked).
    String lotNo,        // LOTNO-mode: the col-A lot label for this sample's group (e.g. "112826").
                         // CAV-mode: null → caller falls back to the file-level lot (G16).
    int measureSeq,      // col D, 1..20
    BigDecimal value,
    String valueText) {

    public ParsedMeasurement {
        // DEV-4 invariant: exactly one of value/valueText is set (mirrors the V8 ck_iqc_meas_value_xor CHECK).
        if ((value == null) == (valueText == null)) {
            throw new IllegalArgumentException(
                "Exactly one of value/valueText must be set (dim=" + dimensionCode + ")");
        }
    }

    public static ParsedMeasurement numeric(String code, int cavityNo, String lotNo, int seq, BigDecimal value) {
        return new ParsedMeasurement(code, cavityNo, lotNo, seq, value, null);
    }
    public static ParsedMeasurement text(String code, int cavityNo, String lotNo, int seq, String valueText) {
        return new ParsedMeasurement(code, cavityNo, lotNo, seq, null, valueText);
    }
}

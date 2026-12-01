package com.smtv.dashboard.iqc.api.dto;

import java.math.BigDecimal;

/** One raw measured sample. Exactly one of {@code value} (numeric) / {@code valueText} (non-numeric, DEV-4)
 *  is set. {@code isOk} is COMPUTED from the tolerance window (DEV-3) for numeric samples and is
 *  {@code null} (N/A) for non-numeric ones; it is distinct from the sheet's per-dimension verdict. */
public record CavitySampleDto(
    int cavityNo,
    int measureSeq,
    BigDecimal value,
    String valueText,
    Boolean isOk,
    // LOTNO-mode: the lot this sample belongs to (col A). Null in CAV mode / pre-column rows; the
    // matrix falls back to the lot's aggregate label then.
    String lotNo
) {}

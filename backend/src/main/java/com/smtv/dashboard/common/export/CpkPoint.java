package com.smtv.dashboard.common.export;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/** One lot's capability point on the exported "Cpk theo lô" chart: the x-axis label and that lot's
 *  Cpk. The history builders drop lots with no capability (a constant series — Cpk undefined) so the
 *  line stays unbroken; a null that reaches here anyway is written as a BLANK cell, which the chart
 *  gaps rather than plotting a fabricated zero. */
public record CpkPoint(String label, Double cpk) {

    /** Points are labelled by inspection date ("190526"). Lot identifiers are deliberately NOT used:
     *  an iqc_lots row is (component × ngày) so its lot_no is the whole day's lots joined, and an axis
     *  tick has no room for that — the date identifies the point the reader is looking for. */
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("ddMMyy");

    public static CpkPoint of(LocalDate date, Double cpk) {
        return new CpkPoint(date != null ? DATE_FMT.format(date) : "—", cpk);
    }
}

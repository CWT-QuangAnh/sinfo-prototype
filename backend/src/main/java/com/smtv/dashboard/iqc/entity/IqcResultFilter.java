package com.smtv.dashboard.iqc.entity;

/**
 * User-facing "Đánh giá" filter for the IQC monthly overview. Buckets are NOT mutually exclusive —
 * a lot may match more than one (the UI only ever sends one at a time):
 * <ul>
 *   <li>{@code OK}   → status = OK</li>
 *   <li>{@code NG}   → status = NG</li>
 *   <li>{@code WARN} ("Sát NG") → warnCount &gt; 0, whatever the status</li>
 * </ul>
 * Separate from {@link IqcLotStatus}: both may be supplied and AND together.
 */
public enum IqcResultFilter { OK, NG, WARN }

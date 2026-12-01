package com.smtv.dashboard.oqc.entity;

/**
 * User-facing "Đánh giá" filter for the OQC lots list. Buckets are NOT mutually exclusive — a lot may
 * match more than one (the UI only ever sends one at a time). Mirrors the IQC filter semantics:
 * <ul>
 *   <li>{@code OK}   → status = OK</li>
 *   <li>{@code NG}   → status = NG</li>
 *   <li>{@code WARN} ("Sát NG") → warnCount &gt; 0, whatever the status</li>
 * </ul>
 */
public enum OqcResultFilter { OK, NG, WARN }

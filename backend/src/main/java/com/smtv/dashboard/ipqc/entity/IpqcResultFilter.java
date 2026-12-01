package com.smtv.dashboard.ipqc.entity;

/**
 * User-facing "Đánh giá" filter for the IPQC per-machine list. Buckets are NOT mutually exclusive —
 * the UI only ever sends one:
 * <ul>
 *   <li>{@code OK}   → lot verdict = OK</li>
 *   <li>{@code NG}   → lot verdict = NG</li>
 *   <li>{@code WARN} ("Sát NG") → warnCount &gt; 0, whatever the verdict</li>
 * </ul>
 */
public enum IpqcResultFilter { OK, NG, WARN }

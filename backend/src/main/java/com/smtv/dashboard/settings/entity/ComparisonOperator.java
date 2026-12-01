package com.smtv.dashboard.settings.entity;

/**
 * Comparison operator shown on a "Mục tiêu" target caption (=, &gt;, &lt;, ≥, ≤).
 * Display-only: it changes the wall caption, never any pass/fail evaluation. {@code EQ} renders no
 * sign on the wall. Persisted as its name via {@code @Enumerated(STRING)}.
 */
public enum ComparisonOperator { EQ, GT, LT, GTE, LTE }

package com.smtv.dashboard.ipqc.query;

import com.smtv.dashboard.iqc.stats.SpcResult;

import java.util.List;

/** IPQC SPC panel payload: pooled capability ({@code spc}) plus a per-lot trend.
 *  Single-lot mode (no date range) returns a one-element trend for the anchor lot. */
public record IpqcSpcResponse(SpcResult spc, List<IpqcSpcTrendPoint> trend) {}

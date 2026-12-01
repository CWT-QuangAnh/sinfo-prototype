package com.smtv.dashboard.oqc.ingest;

/** Outcome of upserting one OQC measurement file (one lot). */
public record OqcUpsertStats(
    Long lotId, boolean unchanged,
    int inserted, int ok, int ng, int warn, int skipped, String sourceRowHash
) {}

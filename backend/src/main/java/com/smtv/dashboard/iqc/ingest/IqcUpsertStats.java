package com.smtv.dashboard.iqc.ingest;

/** Outcome of upserting one measurement file. */
public record IqcUpsertStats(
    Long lotId, boolean unchanged,
    int inserted, int ok, int ng, int warn, int skipped, String sourceRowHash
) {}

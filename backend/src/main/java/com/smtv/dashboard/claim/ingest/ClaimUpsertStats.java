package com.smtv.dashboard.claim.ingest;

/** upserted/skipped are claim rows; {@code deleted} = rows previously ingested from this file that the
 *  current parse no longer contains (sync-mirror — a row the factory deleted in Excel). */
public record ClaimUpsertStats(int upserted, int skipped, int deleted) {}

package com.smtv.dashboard.btcl.ingest;

/** upserted/skipped are BTCL incident rows; {@code deleted} = rows previously ingested from this file
 *  that the current parse no longer contains (sync-mirror — a row the factory deleted in Excel). */
public record BtclUpsertStats(int upserted, int skipped, int deleted) {}

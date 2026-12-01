package com.smtv.dashboard.oqc.ingest;

/** Outcome of upserting one File-1 production plan. {@code upserted} = rows inserted-or-updated;
 *  {@code skipped} = rows whose content hash was unchanged (idempotent re-poll); {@code deleted} =
 *  rows previously ingested from this file no longer in the parse (sync-mirror); {@code unregistered}
 *  = rows dropped because their DRAWING No. is not a registered Mã linh kiện in oqc_products. */
public record OqcArrivalUpsertStats(int upserted, int skipped, int deleted, int unregistered) {}

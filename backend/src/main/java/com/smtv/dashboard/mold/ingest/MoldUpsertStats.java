package com.smtv.dashboard.mold.ingest;

import java.util.Set;

/** upserted/skipped are mold rows (one per pair). presentKeys = natural keys of EVERY row present in
 *  this UPDATE MOLD parse (including hash-skipped ones) — the mark set for sweepExcept. */
public record MoldUpsertStats(int upserted, int skipped, Set<String> presentKeys) {}

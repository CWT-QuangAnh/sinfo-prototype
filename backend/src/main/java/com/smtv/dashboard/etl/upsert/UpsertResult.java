package com.smtv.dashboard.etl.upsert;

/** Outcome of one upsert — drives run-log counters and proves idempotency in tests. */
public enum UpsertResult { INSERTED, UPDATED, UNCHANGED }

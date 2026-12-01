package com.smtv.dashboard.etl.poll;

import com.smtv.dashboard.etl.audit.EtlRunStatus;

/** The uniform ingest entry the poller dispatches into. Each vertical adapts its own service
 *  (most already match this shape; IPQC adapts via a temp file; customer-ncc fans out to two parsers).
 *  Returns the run's {@link EtlRunStatus} so the poller records success/retry directly — it never
 *  queries the audit table to infer the outcome (which would be ambiguous when one source writes
 *  multiple run logs). Implementations record their own etl_run audit row (the vertical services do). */
@FunctionalInterface
public interface IngestFn {
    EtlRunStatus ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy);
}

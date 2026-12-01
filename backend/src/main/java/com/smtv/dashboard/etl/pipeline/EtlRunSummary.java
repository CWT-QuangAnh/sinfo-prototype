package com.smtv.dashboard.etl.pipeline;

import com.smtv.dashboard.etl.audit.EtlRunStatus;

/** Result of one pipeline run, returned to the rescan endpoint and used in tests. */
public record EtlRunSummary(
    Long runId,
    String filePath,
    String parserType,
    EtlRunStatus status,
    int rowCount,
    int okCount,
    int ngCount,
    int errorCount,
    boolean skipped
) {}

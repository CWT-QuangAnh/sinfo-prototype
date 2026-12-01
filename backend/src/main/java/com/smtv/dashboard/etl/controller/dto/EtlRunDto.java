package com.smtv.dashboard.etl.controller.dto;

import com.smtv.dashboard.etl.audit.EtlRunLog;
import com.smtv.dashboard.etl.audit.EtlRunStatus;

import java.time.Instant;

public record EtlRunDto(
    Long id, String filePath, String parserType, String triggerType,
    Instant startedAt, Instant finishedAt, Integer durationMs, EtlRunStatus status,
    int rowCount, int okCount, int ngCount, int errorCount
) {
    public static EtlRunDto from(EtlRunLog r) {
        return new EtlRunDto(r.getId(), r.getFilePath(), r.getParserType(), r.getTriggerType(),
            r.getStartedAt(), r.getFinishedAt(), r.getDurationMs(), r.getStatus(),
            r.getRowCount(), r.getOkCount(), r.getNgCount(), r.getErrorCount());
    }
}

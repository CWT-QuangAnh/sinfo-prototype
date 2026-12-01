package com.smtv.dashboard.etl.audit;

import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

/**
 * Owns the audit lifecycle of one pipeline run: opens a RUNNING {@code etl_run_logs} row, then
 * closes it with counts + final status and folds the result into {@code etl_file_state}
 * (last hash/status/processed-at, and the consecutive-fail streak that future retry logic uses).
 * Mirrors {@code AuditService}'s REQUIRES_NEW so the audit row survives even if the caller rolls back.
 */
@Service
public class EtlRunRecorder {

    private final EtlRunLogRepository runLogRepo;
    private final EtlFileStateRepository fileStateRepo;

    public EtlRunRecorder(EtlRunLogRepository runLogRepo, EtlFileStateRepository fileStateRepo) {
        this.runLogRepo = runLogRepo;
        this.fileStateRepo = fileStateRepo;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Long open(String filePath, String parserType, String triggerType, Long triggeredBy) {
        EtlRunLog r = new EtlRunLog();
        r.setFilePath(filePath);
        r.setParserType(parserType);
        r.setTriggerType(triggerType);
        r.setStartedAt(Instant.now());
        r.setStatus(EtlRunStatus.RUNNING);
        r.setTriggeredBy(triggeredBy);
        r.setTraceId(MDC.get("traceId"));
        return runLogRepo.save(r).getId();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void complete(Long runId, EtlRunStatus status, int rowCount, int okCount,
                         int ngCount, int errorCount, String fileHash, String errorsJson) {
        EtlRunLog r = runLogRepo.findById(runId)
            .orElseThrow(() -> new IllegalStateException("Unknown ETL run " + runId));
        Instant now = Instant.now();
        r.setFinishedAt(now);
        r.setDurationMs((int) Duration.between(r.getStartedAt(), now).toMillis());
        r.setStatus(status);
        r.setRowCount(rowCount);
        r.setOkCount(okCount);
        r.setNgCount(ngCount);
        r.setErrorCount(errorCount);
        r.setErrorsJson(errorsJson);
        runLogRepo.save(r);

        fileStateRepo.findByFilePath(r.getFilePath()).ifPresent(s -> {
            s.setLastProcessedAt(now);
            s.setLastStatus(status.name());
            if (fileHash != null) s.setLastHash(fileHash);
            s.setConsecutiveFails(status == EtlRunStatus.FAILED ? s.getConsecutiveFails() + 1 : 0);
            fileStateRepo.save(s);
        });
    }
}

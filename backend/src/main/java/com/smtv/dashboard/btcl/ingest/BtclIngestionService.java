package com.smtv.dashboard.btcl.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.btcl.ingest.model.ParsedBtclFile;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class BtclIngestionService {
    private static final Logger log = LoggerFactory.getLogger(BtclIngestionService.class);
    private static final String PARSER_TYPE = "BTCL";

    private final BtclParser parser;
    private final BtclUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public BtclIngestionService(BtclParser parser, BtclUpserter upserter,
                                EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.upserter = upserter;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    public Result ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedBtclFile f = parser.parse(bytes);
            BtclUpsertStats s = upserter.upsert(f, filePath, runId);
            if (s.deleted() > 0) {
                log.info("BTCL {}: sync removed {} stale row(s) no longer in the file", filePath, s.deleted());
            }
            EtlRunStatus status = f.warnings().isEmpty() ? EtlRunStatus.SUCCESS : EtlRunStatus.PARTIAL;
            String errorsJson = f.warnings().isEmpty() ? null
                : objectMapper.writeValueAsString(f.warnings());
            recorder.complete(runId, status, s.upserted(), 0, 0, f.warnings().size(), null, errorsJson);
            return new Result(runId, status, s.upserted(), s.skipped());
        } catch (Exception e) {
            log.error("BTCL ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditFailure) {
                log.error("BTCL: failed to record FAILED audit run for {}", filePath, auditFailure);
            }
            return new Result(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    public record Result(Long runId, EtlRunStatus status, int upserted, int skipped) {}
}

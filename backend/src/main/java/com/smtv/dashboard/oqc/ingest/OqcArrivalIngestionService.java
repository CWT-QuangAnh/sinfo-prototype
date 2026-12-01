package com.smtv.dashboard.oqc.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcArrivalRow;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

/** Audited entry point to ingest one File-1 production plan into {@code oqc_arrivals}.
 *  Idempotent (per-row natural-key hash skip) so re-polling is safe. Never throws on a bad file —
 *  records FAILED and returns (mirrors OqcIngestionService / IqcArrivalIngestionService). */
@Service
public class OqcArrivalIngestionService {

    private static final Logger log = LoggerFactory.getLogger(OqcArrivalIngestionService.class);
    private static final String PARSER_TYPE = "OQC_PLAN";

    private final OqcArrivalParser parser;
    private final OqcArrivalUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public OqcArrivalIngestionService(OqcArrivalParser parser, OqcArrivalUpserter upserter,
                                      EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.upserter = upserter;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    public Result ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            List<ParsedOqcArrivalRow> rows = parser.parse(bytes);
            OqcArrivalUpsertStats s = upserter.upsert(rows, filePath, runId);
            if (s.deleted() > 0) {
                log.info("OQC plan {}: sync removed {} stale row(s) no longer in the file", filePath, s.deleted());
            }
            if (s.unregistered() > 0) {
                log.info("OQC plan {}: {} row(s) skipped — DRAWING No. not a registered Mã linh kiện",
                    filePath, s.unregistered());
            }
            // skipped = rows unchanged since the last poll (normal idempotent case), not a failure → SUCCESS.
            String note = s.unregistered() > 0
                ? objectMapper.writeValueAsString(
                    List.of(s.unregistered() + " row(s) skipped: unregistered DRAWING No."))
                : null;
            recorder.complete(runId, EtlRunStatus.SUCCESS, s.upserted(), 0, 0, 0, null, note);
            return new Result(runId, EtlRunStatus.SUCCESS, s.upserted(), s.skipped());
        } catch (Exception e) {
            log.error("OQC plan ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditFailure) {
                log.error("OQC plan: failed to record FAILED audit run for {}", filePath, auditFailure);
            }
            return new Result(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    public record Result(Long runId, EtlRunStatus status, int upserted, int skipped) {}
}

package com.smtv.dashboard.iqc.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.iqc.ingest.IqcArrivalParser.ParsedArrivalFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

/** Entry point to ingest one IQC arrival schedule ("Lịch hàng về") workbook into
 *  {@code iqc_arrivals}, audited via EtlRunRecorder. Idempotent (hash-checked) so re-polling is safe. */
@Service
public class IqcArrivalIngestionService {

    private static final Logger log = LoggerFactory.getLogger(IqcArrivalIngestionService.class);
    private static final String PARSER_TYPE = "IQC_ARRIVAL";

    private final IqcArrivalParser parser;
    private final IqcArrivalUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public IqcArrivalIngestionService(IqcArrivalParser parser, IqcArrivalUpserter upserter,
                                      EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.upserter = upserter;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    public Result ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedArrivalFile f = parser.parse(bytes);
            IqcArrivalUpserter.Stats s = upserter.upsertAll(f.sourceMonth(), f.rows(), filePath, runId);
            if (s.deleted() > 0) {
                log.info("IQC arrival {}: sync removed {} stale row(s) no longer in the file",
                    filePath, s.deleted());
            }
            // skipped = rows unchanged since the last poll, which is the normal idempotent case —
            // not a partial failure — so a clean run is SUCCESS even when skipped > 0.
            recorder.complete(runId, EtlRunStatus.SUCCESS, s.upserted(), 0, 0, s.skipped(), null, null);
            return new Result(runId, EtlRunStatus.SUCCESS, s.upserted(), s.skipped());
        } catch (Exception e) {
            log.error("IQC arrival ingest failed for {}", filePath, e);
            // errors_json is JSONB — must be valid JSON; wrap so the audit write cannot itself throw.
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditFailure) {
                log.error("IQC arrival: failed to record FAILED audit run for {}", filePath, auditFailure);
            }
            return new Result(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    public record Result(Long runId, EtlRunStatus status, int upserted, int skipped) {}
}

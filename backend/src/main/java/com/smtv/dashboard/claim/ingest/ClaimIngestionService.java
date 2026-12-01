package com.smtv.dashboard.claim.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.claim.ingest.model.ParsedClaimFile;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

/** Audited entry point to ingest one claim workbook into {@code customer_complaints}.
 *  Idempotent (per-row natural-key hash skip) so re-polling is safe.
 *  Never throws on a bad file — records FAILED and returns (mirrors OqcArrivalIngestionService).
 *  Parse warnings (dropped unknown-category rows, unparseable dates/rates, missing header anchors)
 *  → PARTIAL with the warnings serialized into {@code errors_json}
 *  (mirrors IqcIngestionService's skipped→PARTIAL precedent). */
@Service
public class ClaimIngestionService {

    private static final Logger log = LoggerFactory.getLogger(ClaimIngestionService.class);
    private static final String PARSER_TYPE = "CLAIM";

    private final ClaimParser parser;
    private final ClaimUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public ClaimIngestionService(ClaimParser parser, ClaimUpserter upserter,
                                 EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.upserter = upserter;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    public Result ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedClaimFile f = parser.parse(bytes);
            ClaimUpsertStats s = upserter.upsert(f, filePath, runId);
            if (s.deleted() > 0) {
                log.info("Claim {}: sync removed {} stale row(s) no longer in the file", filePath, s.deleted());
            }
            // Warnings = best-effort parse degradations (dropped rows, missing targets) — the run
            // completed but ops must see it as PARTIAL, never a silently-successful undercount.
            EtlRunStatus status = f.warnings().isEmpty() ? EtlRunStatus.SUCCESS : EtlRunStatus.PARTIAL;
            String errorsJson = f.warnings().isEmpty() ? null
                : objectMapper.writeValueAsString(f.warnings());
            // errorCount carries the parse-warning count (IQC precedent), not hard row errors.
            recorder.complete(runId, status, s.upserted(), 0, 0, f.warnings().size(), null, errorsJson);
            return new Result(runId, status, s.upserted(), s.skipped());
        } catch (Exception e) {
            log.error("Claim ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditFailure) {
                log.error("Claim: failed to record FAILED audit run for {}", filePath, auditFailure);
            }
            return new Result(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    public record Result(Long runId, EtlRunStatus status, int upserted, int skipped) {}
}

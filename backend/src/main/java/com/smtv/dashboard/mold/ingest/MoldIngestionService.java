package com.smtv.dashboard.mold.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/** Audited entry point to ingest one mold lifespan workbook into {@code mold_lifespans}.
 *  Idempotent (per-row natural-key hash skip) so re-polling is safe.
 *  Never throws on a bad file — records FAILED and returns (mirrors ClaimIngestionService).
 *  Parse warnings (pair-classifier mismatches, blank drawing codes) → PARTIAL with the warnings
 *  serialized into {@code errors_json}. */
@Service
public class MoldIngestionService {

    private static final Logger log = LoggerFactory.getLogger(MoldIngestionService.class);
    private static final String PARSER_TYPE = "MOLD";

    private final MoldParser parser;
    private final MoldIngestWriter writer;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public MoldIngestionService(MoldParser parser, MoldIngestWriter writer,
                                EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.writer = writer;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    public Result ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedMoldFile active = parser.parse(bytes);   // UPDATE MOLD — fatal if missing → FAILED
            List<String> warnings = new ArrayList<>(active.warnings());

            ParsedMoldFile retired = null;                 // archive sheet is non-fatal (guard)
            try {
                retired = parser.parse(bytes, MoldParser.RETIRED_SHEET);
                warnings.addAll(retired.warnings());
            } catch (Exception re) {
                warnings.add("Retired sheet skipped: " + re.getMessage());
                log.warn("Mold retired sheet skipped for {}", filePath, re);
            }

            MoldIngestWriter.WriteStats w = writer.write(active, retired, filePath, runId);
            if (w.retiredOutcome() == MoldRetiredLogWriter.Outcome.SKIPPED_EMPTY_GUARD) {
                warnings.add("Retired sheet parsed 0 rows but log has " + w.retired()
                    + " rows — skipped refresh to avoid wiping the archive");
            }

            EtlRunStatus status = warnings.isEmpty() ? EtlRunStatus.SUCCESS : EtlRunStatus.PARTIAL;
            String errorsJson = warnings.isEmpty() ? null : objectMapper.writeValueAsString(warnings);
            recorder.complete(runId, status, w.upserted(), 0, 0, warnings.size(), null, errorsJson);
            log.info("Mold ingest {}: active upserted={} swept={} retired={} ({})",
                status, w.upserted(), w.swept(), w.retired(), w.retiredOutcome());
            return new Result(runId, status, w.upserted(), w.skipped(), w.swept(), w.retired());
        } catch (Exception e) {
            log.error("Mold ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditFailure) {
                log.error("Mold: failed to record FAILED audit run for {}", filePath, auditFailure);
            }
            return new Result(runId, EtlRunStatus.FAILED, 0, 0, 0, 0);
        }
    }

    public record Result(Long runId, EtlRunStatus status, int upserted, int skipped, int swept, int retired) {}
}

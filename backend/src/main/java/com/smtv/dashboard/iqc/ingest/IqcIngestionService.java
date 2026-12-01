package com.smtv.dashboard.iqc.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.iqc.ingest.model.ParsedMeasurementFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

/** Single entry point to ingest one IQC measurement workbook, audited via EtlRunRecorder. */
@Service
public class IqcIngestionService {

    private static final Logger log = LoggerFactory.getLogger(IqcIngestionService.class);
    private static final String PARSER_TYPE = "IQC";

    private final IqcMeasurementParser parser;
    private final IqcUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public IqcIngestionService(IqcMeasurementParser parser, IqcUpserter upserter,
                               EtlRunRecorder recorder, ObjectMapper objectMapper, Clock clock) {
        this.parser = parser; this.upserter = upserter; this.recorder = recorder;
        this.objectMapper = objectMapper; this.clock = clock;
    }

    /** @return a summary; never throws on a single bad file — records FAILED and returns. */
    public IqcIngestResult ingestMeasurementFile(byte[] bytes, String filePath,
                                                 String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedMeasurementFile f = parser.parse(bytes);
            String skipReason = skipReason(f.inspectionDate(), LocalDate.now(clock));
            if (skipReason != null) {
                // Not-yet-inspected data: a template file with no "Ngày KT" (H7) or a future-dated
                // (planned) folder. Skip cleanly — record SUCCESS with 0 rows, not FAILED, so the ETL
                // log stays quiet and the poller advances past it.
                log.info("IQC: skipping {} — {}", filePath, skipReason);
                recorder.complete(runId, EtlRunStatus.SUCCESS, 0, 0, 0, 0, null, null);
                return new IqcIngestResult(runId, EtlRunStatus.SUCCESS, false, 0, 0, 0, 0, 0);
            }
            List<IqcUpsertStats> lots = upserter.upsert(f, filePath, runId);
            int inserted = lots.stream().mapToInt(IqcUpsertStats::inserted).sum();
            int skipped  = lots.stream().mapToInt(IqcUpsertStats::skipped).sum();
            // Per-dimension verdicts are IDENTICAL across every lot of a file (row 57 is per-dimension
            // for the whole sheet — Task 10), so run-level OK/WARN/NG = ONE representative lot's counts,
            // NOT the sum. Summing would inflate N-fold for an N-lot LOTNO file. All lots carry equal
            // counts because the hash (which gates "unchanged") includes the verdicts.
            int ok = 0, ng = 0, warn = 0;
            if (!lots.isEmpty()) {
                IqcUpsertStats rep = lots.get(0);
                ok = rep.ok(); ng = rep.ng(); warn = rep.warn();
            }
            boolean unchanged = !lots.isEmpty() && lots.stream().allMatch(IqcUpsertStats::unchanged);
            EtlRunStatus status = skipped > 0 ? EtlRunStatus.PARTIAL : EtlRunStatus.SUCCESS;
            // File-level hash computed + passed to the recorder so a future poller can register an
            // etl_file_state row and skip an unchanged file. NOTE: in THIS slice no etl_file_state row
            // is created — EtlRunRecorder.complete only updates the run log if a state row exists — so
            // skip-unchanged is NOT yet active end-to-end. Idempotency is enforced per-lot in the upsert.
            // TODO(b-iqc-poller): register/upsert etl_file_state(filePath, fileHash) to activate skip.
            String fileHash = lots.isEmpty() ? null : sha256(lots.stream()
                .map(IqcUpsertStats::sourceRowHash).filter(h -> h != null).reduce("", String::concat));
            recorder.complete(runId, status, inserted, ok, ng, skipped, fileHash, null);
            return new IqcIngestResult(runId, status, unchanged, inserted, ok, ng, warn, skipped);
        } catch (Exception e) {
            log.error("IQC ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(
                    List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditEx) {
                log.error("IQC ingest audit record failed for {}", filePath, auditEx);
            }
            return new IqcIngestResult(runId, EtlRunStatus.FAILED, false, 0, 0, 0, 0, 0);
        }
    }

    /** @return null to ingest, else the reason a file is skipped: no "Ngày KT" (H7) in the workbook,
     *  or an inspection date after today (a planned / not-yet-inspected folder). */
    static String skipReason(LocalDate inspectionDate, LocalDate today) {
        if (inspectionDate == null) return "no Ngày KT (H7) in the workbook";
        if (inspectionDate.isAfter(today)) return "inspection date " + inspectionDate + " is after today " + today;
        return null;
    }

    private static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) { throw new IllegalStateException("SHA-256 unavailable", e); }
    }

    public record IqcIngestResult(Long runId, EtlRunStatus status, boolean unchanged,
                                  int inserted, int ok, int ng, int warn, int skipped) {}
}

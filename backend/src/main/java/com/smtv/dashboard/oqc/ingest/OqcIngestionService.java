package com.smtv.dashboard.oqc.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

/** Single entry point to ingest one OQC measurement workbook, audited via EtlRunRecorder. */
@Service
public class OqcIngestionService {

    private static final Logger log = LoggerFactory.getLogger(OqcIngestionService.class);
    private static final String PARSER_TYPE = "OQC";

    private final OqcMeasurementParser parser;
    private final OqcUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;
    private final YearMonth minMonth;   // null when not configured — ingest every month

    public OqcIngestionService(OqcMeasurementParser parser, OqcUpserter upserter,
                               EtlRunRecorder recorder, ObjectMapper objectMapper,
                               @Value("${smtv.oqc.meas.min-month:}") String minMonthRaw) {
        this.parser = parser; this.upserter = upserter; this.recorder = recorder;
        this.objectMapper = objectMapper;
        this.minMonth = (minMonthRaw == null || minMonthRaw.isBlank())
            ? null
            : YearMonth.parse(minMonthRaw.trim());   // malformed → fail fast at bean creation
    }

    /**
     * True when a file's inspection month falls before the configured cutoff (so it must be skipped).
     * Never skips when no cutoff is set or the inspection date is unknown — an undatable file is let
     * through to ingest rather than silently dropped. The cutoff month itself is INCLUSIVE.
     */
    static boolean beforeCutoff(LocalDate inspectionDate, YearMonth minMonth) {
        return minMonth != null && inspectionDate != null
            && YearMonth.from(inspectionDate).isBefore(minMonth);
    }

    /** @return a summary; never throws on a single bad file — records FAILED and returns. */
    public OqcIngestResult ingestMeasurementFile(byte[] bytes, String filePath,
                                                 String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedOqcFile f = parser.parse(bytes, fileName(filePath));
            if (beforeCutoff(f.inspectionDate(), minMonth)) {
                // Pre-cutoff historical file — record a clean, zero-row SUCCESS so the poller marks it
                // processed (no re-parse next cycle) and never persists the old lot.
                log.info("OQC {}: inspection month {} is before cutoff {} — skipped",
                    filePath, YearMonth.from(f.inspectionDate()), minMonth);
                String skipNote = objectMapper.writeValueAsString(
                    List.of("skipped: inspection month before cutoff " + minMonth));
                recorder.complete(runId, EtlRunStatus.SUCCESS, 0, 0, 0, 0, null, skipNote);
                return new OqcIngestResult(runId, EtlRunStatus.SUCCESS, false, 0, 0, 0, 0, 0);
            }
            OqcUpsertStats s = upserter.upsert(f, filePath, runId);
            int inserted = s.inserted();
            int skipped = s.skipped();
            boolean unchanged = s.lotId() != null && s.unchanged();
            // Unresolved dimensions (an item with no drawing_dimensions master row) are an EXPECTED
            // master-data gap for OQC, not an ingest failure — most inspection items are qualitative and
            // have no dimension master. So a parsed+persisted file is SUCCESS; the skipped count is
            // surfaced via a log + an informational note, NOT by forcing PARTIAL (PARTIAL must mean a
            // genuine partial failure). errorCount stays 0 so the audit tallies are unit-consistent:
            // rowCount = measurement rows, okCount/ngCount = dimensions, errorCount = real errors.
            // (The parser is all-or-nothing — a malformed file throws → the catch records FAILED — so
            // PARTIAL is not produced on this happy path.)
            if (skipped > 0) {
                log.info("OQC {}: {} sample(s) skipped — no matching drawing_dimension (master gap)",
                    filePath, skipped);
            }
            String note = skipped > 0
                ? objectMapper.writeValueAsString(
                    List.of(skipped + " sample(s) skipped: no matching drawing_dimension"))
                : null;
            recorder.complete(runId, EtlRunStatus.SUCCESS, inserted, s.ok(), s.ng(), 0, s.sourceRowHash(), note);
            return new OqcIngestResult(runId, EtlRunStatus.SUCCESS, unchanged, inserted, s.ok(), s.ng(), s.warn(), skipped);
        } catch (Exception e) {
            log.error("OQC ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditEx) {
                log.error("OQC ingest audit record failed for {}", filePath, auditEx);
            }
            return new OqcIngestResult(runId, EtlRunStatus.FAILED, false, 0, 0, 0, 0, 0);
        }
    }

    /** Basename of a source path (last segment after '/' or '\'), for the parser's filename-based lot
     *  recovery. Null-safe — a null path yields null (parser then just can't recover a blank O7). */
    static String fileName(String filePath) {
        if (filePath == null) return null;
        int slash = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
        return slash >= 0 ? filePath.substring(slash + 1) : filePath;
    }

    public record OqcIngestResult(Long runId, EtlRunStatus status, boolean unchanged,
                                  int inserted, int ok, int ng, int warn, int skipped) {}
}

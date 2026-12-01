package com.smtv.dashboard.ph.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.ph.entity.PhReading;
import com.smtv.dashboard.ph.entity.PhReadingHistory;
import com.smtv.dashboard.ph.ingest.PhParseResult.ParsedPhFile;
import com.smtv.dashboard.ph.ingest.PhParseResult.ParsedPhRow;
import com.smtv.dashboard.ph.repository.PhReadingHistoryRepository;
import com.smtv.dashboard.ph.repository.PhReadingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
public class PhIngestionService {

    private static final Logger log = LoggerFactory.getLogger(PhIngestionService.class);
    private static final String PARSER_TYPE = "PH";
    private static final int SNAPSHOT_ID = 1;

    private final PhParser parser;
    private final PhReadingRepository snapshotRepo;
    private final PhReadingHistoryRepository historyRepo;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public PhIngestionService(PhParser parser, PhReadingRepository snapshotRepo,
                              PhReadingHistoryRepository historyRepo,
                              EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.snapshotRepo = snapshotRepo;
        this.historyRepo = historyRepo;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    public PhIngestResult ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedPhFile parsed = parser.parse(bytes);
            int historyUpserts = 0;

            for (ParsedPhRow row : parsed.rows()) {
                PhReadingHistory existing = historyRepo.findByReadAt(row.readAt()).orElse(null);
                if (existing == null) {
                    historyRepo.save(new PhReadingHistory(row.readAt(), row.phStpValue(), row.phWwtpValue()));
                } else {
                    // Same timestamp re-ingested: source file is the source of truth — update both values.
                    existing.setPhStpValue(row.phStpValue());
                    existing.setPhWwtpValue(row.phWwtpValue());
                    historyRepo.save(existing);
                }
                historyUpserts++;
            }

            refreshSnapshot(parsed.rows());

            EtlRunStatus status = parsed.warnings().isEmpty() ? EtlRunStatus.SUCCESS : EtlRunStatus.PARTIAL;
            String errorsJson = parsed.warnings().isEmpty() ? null
                : objectMapper.writeValueAsString(parsed.warnings());
            recorder.complete(runId, status, historyUpserts, 0, 0, parsed.warnings().size(), null, errorsJson);
            return new PhIngestResult(runId, status, historyUpserts, parsed.warnings().size());

        } catch (Exception e) {
            log.error("PH ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditFailure) {
                log.error("PH: failed to record FAILED audit run for {}", filePath, auditFailure);
            }
            return new PhIngestResult(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    /**
     * Refresh the singleton snapshot (id = 1) to the latest reading. Per system, take the value from
     * the row with the greatest read_at that actually has that system's value (so a later blank cell
     * never wipes an earlier real reading). The snapshot read_at is the newest of the two.
     */
    private void refreshSnapshot(List<ParsedPhRow> rows) {
        Instant stpAt = null, wwtpAt = null, newest = null;
        Double stp = null, wwtp = null;
        for (ParsedPhRow row : rows) {
            if (row.phStpValue() != null && (stpAt == null || row.readAt().isAfter(stpAt))) {
                stpAt = row.readAt(); stp = row.phStpValue();
            }
            if (row.phWwtpValue() != null && (wwtpAt == null || row.readAt().isAfter(wwtpAt))) {
                wwtpAt = row.readAt(); wwtp = row.phWwtpValue();
            }
        }
        newest = latest(stpAt, wwtpAt);
        if (newest == null) return;  // nothing to apply

        PhReading snap = snapshotRepo.findById(SNAPSHOT_ID).orElse(null);
        if (snap == null) {
            log.warn("PH ingest: snapshot row id={} missing — skipping snapshot update (check V45 seed)", SNAPSHOT_ID);
            return;
        }
        // Global newer-than-snapshot guard. Safe because PH has a single source workbook that is
        // re-parsed in full each poll, so `rows` always carries the whole history and `newest` is the
        // true global max. If PH ever gains a second/rotating source, this guard must move per-system.
        if (snap.getReadAt() != null && !newest.isAfter(snap.getReadAt())) return;  // not newer — keep current
        if (stp != null)  snap.setPhStpValue(stp);
        if (wwtp != null) snap.setPhWwtpValue(wwtp);
        snap.setReadAt(newest);
        snapshotRepo.save(snap);
    }

    private static Instant latest(Instant a, Instant b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.isAfter(b) ? a : b;
    }

    public record PhIngestResult(Long runId, EtlRunStatus status, int historyUpserts, int warnings) {}
}

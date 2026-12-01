package com.smtv.dashboard.ipqc.plan;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.File;
import java.util.List;

/**
 * Single entry point to ingest one IPQC plan workbook, audited via EtlRunRecorder.
 * Mirrors {@link com.smtv.dashboard.iqc.ingest.IqcIngestionService} exactly:
 * never throws to the caller — catches, logs, and records a FAILED etl_run on error.
 */
@Service
public class IpqcPlanIngestionService {

    private static final Logger log = LoggerFactory.getLogger(IpqcPlanIngestionService.class);
    private static final String PARSER_TYPE = "IPQC_PLAN";
    private static final String TRIGGER_MANUAL = "MANUAL";

    private final IpqcPlanParser parser;
    private final IpqcPlanUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public IpqcPlanIngestionService(IpqcPlanParser parser, IpqcPlanUpserter upserter,
                                    EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser;
        this.upserter = upserter;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    /**
     * Opens, parses, and upserts all rows in the plan workbook. Writes an etl_run audit record.
     * Never throws — returns an {@link IngestResult} with FAILED status on error.
     */
    public IngestResult ingest(File file) {
        String filePath = file.getAbsolutePath();
        Long runId = recorder.open(filePath, PARSER_TYPE, TRIGGER_MANUAL, null);
        try {
            List<MachinePlanRow> rows;
            try (Workbook wb = WorkbookFactory.create(file)) {
                rows = parser.parse(wb);
            }
            int inserted = 0;
            int updated = 0;
            for (MachinePlanRow row : rows) {
                IpqcPlanUpserter.Stats s = upserter.upsert(row, filePath);
                inserted += s.inserted();
                updated  += s.updated();
            }
            int rowCount = inserted + updated;
            recorder.complete(runId, EtlRunStatus.SUCCESS, rowCount, rowCount, 0, 0, null, null);
            log.info("IPQC_PLAN ingest: {} rows processed ({} inserted, {} updated) from {}",
                rowCount, inserted, updated, filePath);
            return new IngestResult(runId, EtlRunStatus.SUCCESS, inserted, updated);
        } catch (Exception e) {
            log.error("IPQC_PLAN ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(
                    List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditEx) {
                log.error("IPQC_PLAN ingest audit record failed for {}", filePath, auditEx);
            }
            return new IngestResult(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    public record IngestResult(Long runId, EtlRunStatus status, int inserted, int updated) {}
}

package com.smtv.dashboard.iqc.initialeval.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedInitialEval;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Entry point to ingest one 新規部品検査成績書 (.xlsm) workbook.
 * Parses → upserts idempotently → records an ETL audit row.
 */
@Service
public class IqcInitialEvalIngestionService {

    private static final Logger log = LoggerFactory.getLogger(IqcInitialEvalIngestionService.class);
    private static final String PARSER_TYPE = "IQC_INITIAL_EVAL";

    private final IqcInitialEvalParser parser;
    private final IqcInitialEvalUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public IqcInitialEvalIngestionService(IqcInitialEvalParser parser,
                                          IqcInitialEvalUpserter upserter,
                                          EtlRunRecorder recorder,
                                          ObjectMapper objectMapper) {
        this.parser = parser;
        this.upserter = upserter;
        this.recorder = recorder;
        this.objectMapper = objectMapper;
    }

    /**
     * @return the saved (or updated) {@code iqc_initial_eval} id.
     * On parse/upsert failure, records a FAILED audit row and RE-THROWS — callers must catch.
     * A non-exceptional return always means success.
     */
    public Long ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            ParsedInitialEval parsed = parser.parse(bytes);
            Long id = upserter.upsert(parsed, filePath);
            recorder.complete(runId, EtlRunStatus.SUCCESS, parsed.items().size(),
                0, 0, 0, null, null);
            return id;
        } catch (Exception ex) {
            log.error("IQC initial-eval ingest failed for {}", filePath, ex);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(ex.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditEx) {
                log.error("IQC initial-eval audit record failed for {}", filePath, auditEx);
            }
            throw ex;
        }
    }
}

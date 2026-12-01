package com.smtv.dashboard.ipqc.ingest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.ipqc.ingest.grind.IpqcGrindParser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;

/** Ingests one IPQC result workbook: machine + date from the path, layout-specific parse, idempotent
 *  upsert, audited via EtlRunRecorder. Never throws to the poller — records FAILED and returns. */
@Service
public class IpqcResultIngestionService {

    private static final Logger log = LoggerFactory.getLogger(IpqcResultIngestionService.class);
    private static final String PARSER_TYPE = "IPQC_RESULT";

    private final IpqcResultParser parser;
    private final IpqcPinParser pinParser;
    private final IpqcWeldParser weldParser;
    private final IpqcGrindParser grindParser;
    private final IpqcResultUpserter upserter;
    private final EtlRunRecorder recorder;
    private final ObjectMapper objectMapper;

    public IpqcResultIngestionService(IpqcResultParser parser, IpqcPinParser pinParser,
                                      IpqcWeldParser weldParser, IpqcGrindParser grindParser,
                                      IpqcResultUpserter upserter,
                                      EtlRunRecorder recorder, ObjectMapper objectMapper) {
        this.parser = parser; this.pinParser = pinParser; this.weldParser = weldParser;
        this.grindParser = grindParser;
        this.upserter = upserter; this.recorder = recorder; this.objectMapper = objectMapper;
    }

    public record IngestResult(Long runId, EtlRunStatus status, int lots, int skipped) {}

    public IngestResult ingest(byte[] bytes, String filePath, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(filePath, PARSER_TYPE, triggerType, triggeredBy);
        try {
            String machine = IpqcResultPath.machine(filePath).orElse(null);
            if (isLegacyXls(filePath) && !"GRIND".equals(machine)) {
                // The poll glob admits .xls for the grinding phiếu only; every other parser is .xlsx-based.
                log.info("IPQC result: .xls outside the grinding folder {} — skipping (no lots)", filePath);
                recorder.complete(runId, EtlRunStatus.SUCCESS, 0, 0, 0, 0, null, null);
                return new IngestResult(runId, EtlRunStatus.SUCCESS, 0, 0);
            }
            if ("GRIND".equals(machine)) {
                LocalDate pathDate = IpqcResultPath.date(filePath).orElse(null);   // fallback for a blank date cell
                ParsedResultFile.File parsed = grindParser.parse(bytes);
                if (parsed.lots().isEmpty()) {
                    log.info("IPQC GRIND: no rev-A1 data in {} — skipping", filePath);
                }
                List<IpqcResultUpserter.Stats> stats =
                    upserter.upsert("GRIND", pathDate, parsed, filePath, runId);
                int inserted = stats.stream().mapToInt(IpqcResultUpserter.Stats::inserted).sum();
                int skipped = (int) stats.stream().filter(IpqcResultUpserter.Stats::unchanged).count();
                recorder.complete(runId, EtlRunStatus.SUCCESS, inserted, stats.size(), 0, skipped, null, null);
                log.info("IPQC GRIND: {} → lots={} (skipped {})", filePath, stats.size(), skipped);
                return new IngestResult(runId, EtlRunStatus.SUCCESS, stats.size(), skipped);
            }
            if ("PIN".equals(machine)) {
                int year = IpqcResultPath.year(filePath).orElseThrow(() ->
                    new IllegalStateException("IPQC PIN: cannot derive year from path " + filePath));
                int month = IpqcResultPath.month(filePath).orElseThrow(() ->
                    new IllegalStateException("IPQC PIN: cannot derive month from path " + filePath));
                ParsedResultFile.File parsed = pinParser.parse(bytes, year, month);
                List<IpqcResultUpserter.Stats> stats =
                    upserter.upsert("PIN", null, parsed, filePath, runId);
                int inserted = stats.stream().mapToInt(IpqcResultUpserter.Stats::inserted).sum();
                int skipped = (int) stats.stream().filter(IpqcResultUpserter.Stats::unchanged).count();
                recorder.complete(runId, EtlRunStatus.SUCCESS, inserted, stats.size(), 0, skipped, null, null);
                log.info("IPQC PIN: {} → lots={} (skipped {})", filePath, stats.size(), skipped);
                return new IngestResult(runId, EtlRunStatus.SUCCESS, stats.size(), skipped);
            }
            if ("WELD".equals(machine)) {
                int year = IpqcResultPath.year(filePath).orElseThrow(() ->
                    new IllegalStateException("IPQC WELD: cannot derive year from path " + filePath));
                int month = IpqcResultPath.month(filePath).orElseThrow(() ->
                    new IllegalStateException("IPQC WELD: cannot derive month from path " + filePath));
                LocalDate pathDate = IpqcResultPath.date(filePath).orElse(null);   // fallback for blank-Ngày rows
                ParsedResultFile.File parsed = weldParser.parse(bytes, year, month);
                List<IpqcResultUpserter.Stats> stats =
                    upserter.upsert("WELD", pathDate, parsed, filePath, runId);
                int inserted = stats.stream().mapToInt(IpqcResultUpserter.Stats::inserted).sum();
                int skipped = (int) stats.stream().filter(IpqcResultUpserter.Stats::unchanged).count();
                recorder.complete(runId, EtlRunStatus.SUCCESS, inserted, stats.size(), 0, skipped, null, null);
                log.info("IPQC WELD: {} → lots={} (skipped {})", filePath, stats.size(), skipped);
                return new IngestResult(runId, EtlRunStatus.SUCCESS, stats.size(), skipped);
            }
            MachineLayout layout = machine == null ? null : MachineLayout.of(machine).orElse(null);
            if (layout == null) {
                log.info("IPQC result: out-of-scope/unknown machine for {} — skipping (no lots)", filePath);
                recorder.complete(runId, EtlRunStatus.SUCCESS, 0, 0, 0, 0, null, null);
                return new IngestResult(runId, EtlRunStatus.SUCCESS, 0, 0);
            }
            if ("TAPE".equals(machine) && !IpqcResultPath.isTapeStartOfShiftForm(filePath)) {
                // The legacy multi-sheet TAPE measurement workbook is deprecated — only the "đầu ca"
                // start-of-shift checklist is ingested now.
                log.info("IPQC TAPE: legacy (non-'đầu ca') format for {} — skipping (no lots)", filePath);
                recorder.complete(runId, EtlRunStatus.SUCCESS, 0, 0, 0, 0, null, null);
                return new IngestResult(runId, EtlRunStatus.SUCCESS, 0, 0);
            }
            LocalDate date = IpqcResultPath.date(filePath).orElseThrow(() ->
                new IllegalStateException("IPQC result: cannot derive inspection date from path " + filePath));

            ParsedResultFile.File parsed = parser.parse(bytes, layout);
            List<IpqcResultUpserter.Stats> stats = upserter.upsert(machine, date, parsed, filePath, runId);
            int inserted = stats.stream().mapToInt(IpqcResultUpserter.Stats::inserted).sum();
            int skipped = (int) stats.stream().filter(IpqcResultUpserter.Stats::unchanged).count();
            int lots = stats.size();
            recorder.complete(runId, EtlRunStatus.SUCCESS, inserted, lots, 0, skipped, null, null);
            log.info("IPQC result: {} → machine={} date={} lots={} (skipped {})",
                filePath, machine, date, lots, skipped);
            return new IngestResult(runId, EtlRunStatus.SUCCESS, lots, skipped);
        } catch (Exception e) {
            log.error("IPQC result ingest failed for {}", filePath, e);
            try {
                String errorsJson = objectMapper.writeValueAsString(List.of(String.valueOf(e.getMessage())));
                recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, errorsJson);
            } catch (Exception auditEx) {
                log.error("IPQC result audit record failed for {}", filePath, auditEx);
            }
            return new IngestResult(runId, EtlRunStatus.FAILED, 0, 0);
        }
    }

    private static boolean isLegacyXls(String filePath) {
        return filePath != null && filePath.toLowerCase(java.util.Locale.ROOT).endsWith(".xls");
    }
}

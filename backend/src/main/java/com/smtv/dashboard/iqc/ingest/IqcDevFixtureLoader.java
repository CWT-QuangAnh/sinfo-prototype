package com.smtv.dashboard.iqc.ingest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * On dev-profile startup, loads the three real IQC workbooks from {@code smtv.iqc.fixture-docs-path}
 * through the existing ingestion services so the dashboard has real data to show. The services are
 * idempotent (hash-checked, audited), so re-running on every boot is safe. A missing folder or file
 * is logged at WARN and skipped — it must never break app startup (CI/prod boxes lack these docs).
 * {@code @Order(20)} so IQC measurements load after molds (10) and before the CAV snapshot (30).
 */
@Component
@Profile("dev")
@Order(20)
public class IqcDevFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(IqcDevFixtureLoader.class);
    // etl_run_logs.trigger_type is constrained to POLL|MANUAL|RETRY (ck_etl_run_logs_trigger);
    // a startup fixture load is recorded as MANUAL (one-shot, programmatic).
    private static final String TRIGGER_TYPE = "MANUAL";

    private static final String SCHEDULE_FILE = "LỊCH HÀNG VỀ THÁNG 05.2026.xlsx";
    private static final String CAV_FILE = "Dữ liệu kiểm tra IQC theo cav.xlsm";
    private static final String LOTNO_FILE = "dữ liệu kiểm tra IQC theo lotno.xlsm";

    private final Path docsDir;
    private final IqcIngestionService measurementService;
    private final IqcArrivalIngestionService arrivalService;

    public IqcDevFixtureLoader(
            @Value("${smtv.iqc.fixture-docs-path:}") String docsPath,
            IqcIngestionService measurementService,
            IqcArrivalIngestionService arrivalService) {
        this.docsDir = Path.of(docsPath);
        this.measurementService = measurementService;
        this.arrivalService = arrivalService;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("IQC dev fixtures: docs directory not found at {} — skipping fixture load", docsDir);
            return;
        }
        // Schedule FIRST, then the two measurement files.
        ingestSchedule(docsDir.resolve(SCHEDULE_FILE));
        ingestMeasurement(docsDir.resolve(CAV_FILE));
        ingestMeasurement(docsDir.resolve(LOTNO_FILE));
    }

    private void ingestSchedule(Path file) {
        if (!Files.isRegularFile(file)) {
            log.warn("IQC dev fixtures: schedule file not found at {} — skipping", file);
            return;
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            arrivalService.ingest(bytes, file.toString(), TRIGGER_TYPE, null);
            log.info("IQC dev fixtures: ingested arrival schedule {}", file);
        } catch (Exception e) {
            log.warn("IQC dev fixtures: failed to ingest arrival schedule {} — skipping", file, e);
        }
    }

    private void ingestMeasurement(Path file) {
        if (!Files.isRegularFile(file)) {
            log.warn("IQC dev fixtures: measurement file not found at {} — skipping", file);
            return;
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            measurementService.ingestMeasurementFile(bytes, file.toString(), TRIGGER_TYPE, null);
            log.info("IQC dev fixtures: ingested measurements {}", file);
        } catch (Exception e) {
            log.warn("IQC dev fixtures: failed to ingest measurements {} — skipping", file, e);
        }
    }
}

package com.smtv.dashboard.oqc.ingest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * On dev-profile startup, loads the two real OQC workbooks from {@code smtv.oqc.fixture-docs-path}
 * through the existing ingestion services so the dashboard has real data to show. The services are
 * idempotent (hash-checked, audited), so re-running on every boot is safe. A missing folder or file
 * is logged at WARN and skipped — it must never break app startup (CI/prod boxes lack these docs).
 */
@Component
@Profile("dev")
public class OqcDevFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(OqcDevFixtureLoader.class);
    // etl_run_logs.trigger_type is constrained to POLL|MANUAL|RETRY (ck_etl_run_logs_trigger);
    // a startup fixture load is recorded as MANUAL (one-shot, programmatic). Mirrors IQC.
    private static final String TRIGGER_TYPE = "MANUAL";

    private static final String PLAN_FILE = "1. Kế hoạch sản xuất tháng 6.2026.xlsx";
    private static final String MEAS_FILE = "2. Data xuất hàng D02PYJ001 Thêm lệnh ○,X,△ ((Lot No 260514).xlsx";

    private final Path docsDir;
    private final OqcArrivalIngestionService arrivalService;
    private final OqcIngestionService measurementService;

    public OqcDevFixtureLoader(
            @Value("${smtv.oqc.fixture-docs-path:}") String docsPath,
            OqcArrivalIngestionService arrivalService,
            OqcIngestionService measurementService) {
        this.docsDir = Path.of(docsPath);
        this.arrivalService = arrivalService;
        this.measurementService = measurementService;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("OQC dev fixtures: docs directory not found at {} — skipping fixture load", docsDir);
            return;
        }
        // Plan (File 1) FIRST, then the measurement file (File 2).
        ingestPlan(docsDir.resolve(PLAN_FILE));
        ingestMeasurement(docsDir.resolve(MEAS_FILE));
    }

    private void ingestPlan(Path file) {
        if (!Files.isRegularFile(file)) {
            log.warn("OQC dev fixtures: plan file not found at {} — skipping", file);
            return;
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            arrivalService.ingest(bytes, file.toString(), TRIGGER_TYPE, null);
            log.info("OQC dev fixtures: ingested production plan {}", file);
        } catch (Exception e) {
            log.warn("OQC dev fixtures: failed to ingest production plan {} — skipping", file, e);
        }
    }

    private void ingestMeasurement(Path file) {
        if (!Files.isRegularFile(file)) {
            log.warn("OQC dev fixtures: measurement file not found at {} — skipping", file);
            return;
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            measurementService.ingestMeasurementFile(bytes, file.toString(), TRIGGER_TYPE, null);
            log.info("OQC dev fixtures: ingested measurements {}", file);
        } catch (Exception e) {
            log.warn("OQC dev fixtures: failed to ingest measurements {} — skipping", file, e);
        }
    }
}

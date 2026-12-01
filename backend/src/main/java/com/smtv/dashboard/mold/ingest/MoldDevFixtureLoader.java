package com.smtv.dashboard.mold.ingest;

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

/** Dev-only: ingests the real mold workbook on boot (idempotent — re-runs hash-skip).
 *  Path relative to the backend module dir. Trigger MUST be MANUAL (ck_etl_run_logs_trigger).
 *  {@code @Order(10)} so molds load before IQC (20) and the CAV snapshot (30) — the snapshot is
 *  mold-gated, so the defined-set must exist first. */
@Component
@Profile("dev")
@Order(10)
public class MoldDevFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(MoldDevFixtureLoader.class);
    private static final String FILE = "THEO DÕI TUỔI THỌ KHUÔN Y2023~UPDATE.xlsx";
    private static final String TRIGGER_TYPE = "MANUAL";

    private final Path docsDir;
    private final MoldIngestionService service;

    public MoldDevFixtureLoader(
            @Value("${smtv.mold.fixture-docs-path:}")
            String docsPath,
            MoldIngestionService service) {
        this.docsDir = Path.of(docsPath);
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("Mold dev fixtures: docs dir {} not found — skipping (normal in CI)", docsDir);
            return;
        }
        Path file = docsDir.resolve(FILE);
        if (!Files.isRegularFile(file)) {
            log.warn("Mold dev fixtures: {} not found — skipping", file);
            return;
        }
        try {
            var r = service.ingest(Files.readAllBytes(file), file.toString(), TRIGGER_TYPE, null);
            log.info("Mold dev fixture ingested: status={} upserted={} skipped={}",
                r.status(), r.upserted(), r.skipped());
        } catch (Exception e) {
            log.warn("Mold dev fixture ingest failed — startup continues", e);
        }
    }
}

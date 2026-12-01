package com.smtv.dashboard.claim.ingest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

/** Dev-only: ingests the real claim workbook on boot (idempotent — re-runs hash-skip).
 *  Path relative to the backend module dir. Trigger MUST be MANUAL (ck_etl_run_logs_trigger). */
@Component
@Profile("dev")
public class ClaimDevFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ClaimDevFixtureLoader.class);
    private static final String FILE = "Thông tin khách hàng và NCC.xlsx";
    private static final String TRIGGER_TYPE = "MANUAL";

    private final Path docsDir;
    private final ClaimIngestionService service;

    public ClaimDevFixtureLoader(
            // literal '$' in the default is safe: Spring only resolves placeholders on "${" — a bare '$' (not followed by '{') is left as-is.
            @Value("${smtv.claim.fixture-docs-path:}")
            String docsPath,
            ClaimIngestionService service) {
        this.docsDir = Path.of(docsPath);
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("Claim dev fixtures: docs dir {} not found — skipping (normal in CI)", docsDir);
            return;
        }
        Path file = docsDir.resolve(FILE);
        if (!Files.isRegularFile(file)) {
            log.warn("Claim dev fixtures: {} not found — skipping", file);
            return;
        }
        try {
            var r = service.ingest(Files.readAllBytes(file), file.toString(), TRIGGER_TYPE, null);
            log.info("Claim dev fixture ingested: status={} upserted={} skipped={}",
                r.status(), r.upserted(), r.skipped());
        } catch (Exception e) {
            log.warn("Claim dev fixture ingest failed — startup continues", e);
        }
    }
}

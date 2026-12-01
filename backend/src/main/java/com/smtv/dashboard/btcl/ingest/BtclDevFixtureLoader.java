package com.smtv.dashboard.btcl.ingest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

/** Dev-only: ingest the BTCL sheet from the same customer workbook the claim loader reads. */
@Component
@Profile("dev")
public class BtclDevFixtureLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(BtclDevFixtureLoader.class);
    private static final String FILE = "Thông tin khách hàng và NCC.xlsx";
    private static final String TRIGGER_TYPE = "MANUAL";

    private final Path docsDir;
    private final BtclIngestionService service;

    public BtclDevFixtureLoader(
            @Value("${smtv.claim.fixture-docs-path:}")
            String docsPath,
            BtclIngestionService service) {
        this.docsDir = Path.of(docsPath);
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("BTCL dev fixtures: docs dir {} not found — skipping (normal in CI)", docsDir);
            return;
        }
        Path file = docsDir.resolve(FILE);
        if (!Files.isRegularFile(file)) {
            log.warn("BTCL dev fixtures: {} not found — skipping", file);
            return;
        }
        try {
            var r = service.ingest(Files.readAllBytes(file), file.toString(), TRIGGER_TYPE, null);
            log.info("BTCL dev fixture ingested: status={} upserted={} skipped={}",
                r.status(), r.upserted(), r.skipped());
        } catch (Exception e) {
            log.warn("BTCL dev fixture ingest failed — startup continues", e);
        }
    }
}

package com.smtv.dashboard.ph.ingest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

@Component
@Profile("dev")
public class PhDevFixtureLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(PhDevFixtureLoader.class);
    private static final String FILE = "KẾT QUẢ ĐO PH.xlsx";

    private final Path docsDir;
    private final PhIngestionService service;

    public PhDevFixtureLoader(
            @Value("${smtv.ph.fixture-docs-path:../docs}") String docsPath,
            PhIngestionService service) {
        this.docsDir = Path.of(docsPath);
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments args) {
        Path file = docsDir.resolve(FILE);
        if (!Files.isRegularFile(file)) {
            log.warn("PH dev fixture: {} not found — skipping (normal in CI)", file);
            return;
        }
        try {
            var r = service.ingest(Files.readAllBytes(file), file.toString(), "MANUAL", null);
            log.info("PH dev fixture ingested: status={} historyUpserts={} warnings={}",
                r.status(), r.historyUpserts(), r.warnings());
        } catch (Exception e) {
            log.warn("PH dev fixture ingest failed — startup continues", e);
        }
    }
}

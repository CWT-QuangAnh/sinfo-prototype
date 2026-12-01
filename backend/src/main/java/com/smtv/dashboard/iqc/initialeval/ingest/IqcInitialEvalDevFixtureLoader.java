package com.smtv.dashboard.iqc.initialeval.ingest;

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
 * On dev-profile startup, scans {@code smtv.iqc.initial-eval-docs-path} (default {@code ../docs})
 * up to depth 2 for {@code *_OK.xlsm} workbooks and ingests each through
 * {@link IqcInitialEvalIngestionService}. The service is idempotent (hash-checked), so re-running
 * on every boot is safe. A missing folder or per-file failure is logged at WARN and skipped —
 * it must never break app startup (CI/prod boxes lack these docs).
 * <p>
 * {@code @Order(25)} so initial-eval loads after IQC measurements ({@code @Order(20)})
 * and before the CAV snapshot ({@code @Order(30)}).
 */
@Component
@Profile("dev")
@Order(25)
public class IqcInitialEvalDevFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(IqcInitialEvalDevFixtureLoader.class);

    private final Path docsDir;
    private final IqcInitialEvalIngestionService service;

    public IqcInitialEvalDevFixtureLoader(
            @Value("${smtv.iqc.initial-eval-docs-path:../docs}") String docsPath,
            IqcInitialEvalIngestionService service) {
        this.docsDir = Path.of(docsPath);
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("IQC initial-eval fixtures: dir not found at {} — skipping", docsDir);
            return;
        }
        try (var paths = Files.walk(docsDir, 2)) {
            paths.filter(p -> p.getFileName().toString().toLowerCase().endsWith("_ok.xlsm"))
                 .forEach(this::ingestOne);
        } catch (Exception e) {
            log.warn("IQC initial-eval fixtures: walk failed under {} — skipping", docsDir, e);
        }
    }

    private void ingestOne(Path file) {
        try {
            service.ingest(Files.readAllBytes(file), file.toString(), "MANUAL", null);
            log.info("IQC initial-eval fixtures: ingested {}", file);
        } catch (Exception e) {
            log.warn("IQC initial-eval fixtures: failed to ingest {} — skipping", file, e);
        }
    }
}

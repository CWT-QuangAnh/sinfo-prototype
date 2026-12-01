package com.smtv.dashboard.ipqc.plan;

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
 * On dev-profile startup, loads the real IPQC plan workbook through the ingestion service
 * so the dashboard has real plan data to show. The service is idempotent (upsert by key), so
 * re-running on every boot is safe. A missing folder or file is logged at WARN and skipped —
 * it must never break app startup (CI/prod boxes lack these docs).
 *
 * <p>Mirrors {@link com.smtv.dashboard.iqc.ingest.IqcDevFixtureLoader} exactly:
 * same {@code @Profile("dev")}, same path-resolution approach
 * ({@code @Value} with {@code Path.of(docsPath)}), same skip-if-absent behaviour.
 */
@Component
@Profile("dev")
public class IpqcPlanFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(IpqcPlanFixtureLoader.class);

    private static final String PLAN_FILE =
        "Kế hoạch kiểm tra công đoạn trước 2026.xlsx";

    private final Path docsDir;
    private final IpqcPlanIngestionService ingestionService;

    public IpqcPlanFixtureLoader(
            @Value("${smtv.ipqc.plan.fixture-docs-path:}") String docsPath,
            IpqcPlanIngestionService ingestionService) {
        this.docsDir = Path.of(docsPath);
        this.ingestionService = ingestionService;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!Files.isDirectory(docsDir)) {
            log.warn("IPQC plan dev fixtures: docs directory not found at {} — skipping fixture load", docsDir);
            return;
        }
        ingestPlan(docsDir.resolve(PLAN_FILE));
    }

    private void ingestPlan(Path file) {
        if (!Files.isRegularFile(file)) {
            log.warn("IPQC plan dev fixtures: plan file not found at {} — skipping", file);
            return;
        }
        try {
            ingestionService.ingest(file.toFile());
            log.info("IPQC plan dev fixtures: ingested plan file {}", file);
        } catch (Exception e) {
            log.warn("IPQC plan dev fixtures: failed to ingest plan file {} — skipping", file, e);
        }
    }
}

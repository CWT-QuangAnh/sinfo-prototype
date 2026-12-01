package com.smtv.dashboard.ipqc.ingest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Stream;

/** On dev-profile startup, walks the local IPQC result tree and ingests every result .xlsx so the
 *  detail/SPC screens have data. Missing folder → WARN + skip (never breaks startup). Idempotent. */
@Component
@Profile("dev")
public class IpqcResultFixtureLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(IpqcResultFixtureLoader.class);

    // etl_run_logs.trigger_type is constrained to POLL|MANUAL|RETRY (ck_etl_run_logs_trigger);
    // dev fixtures are a manual ingest, mirroring every other *DevFixtureLoader.
    private static final String TRIGGER_TYPE = "MANUAL";

    private final Path root;
    private final IpqcResultIngestionService service;

    public IpqcResultFixtureLoader(
            @Value("${smtv.ipqc.result.fixture-docs-path:}") String docsPath,
            IpqcResultIngestionService service) {
        this.root = (docsPath == null || docsPath.isBlank()) ? null : Path.of(docsPath);
        this.service = service;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (root == null || !Files.isDirectory(root)) {
            log.warn("IPQC result dev fixtures: path {} not found — skipping", root);
            return;
        }
        try (Stream<Path> walk = Files.walk(root)) {
            List<Path> files = latestPerPinMonth(walk.filter(Files::isRegularFile)
                .filter(IpqcResultFixtureLoader::isResultFile)
                .toList());
            int ok = 0;
            for (Path p : files) {
                try {
                    service.ingest(Files.readAllBytes(p), p.toString(), TRIGGER_TYPE, null);
                    ok++;
                } catch (Exception e) {
                    log.warn("IPQC result dev fixtures: failed {} — skipping", p, e);
                }
            }
            log.info("IPQC result dev fixtures: ingested {}/{} files from {}", ok, files.size(), root);
        } catch (Exception e) {
            log.warn("IPQC result dev fixtures: walk failed for {} — skipping", root, e);
        }
    }

    /** For PIN files, keep only the latest-mtime file per month folder (a month may hold several copies).
     *  Non-PIN files pass through unchanged. Grouping key = parent folder of a PIN path. The literal is
     *  NFC-normalized to match nfc(...) of the (possibly NFD, on macOS) path. */
    static List<Path> latestPerPinMonth(List<Path> files) {
        String pinMarker = Normalizer.normalize("dập chân pin", Normalizer.Form.NFC);
        Map<String, Path> latestPin = new LinkedHashMap<>();
        List<Path> out = new ArrayList<>();
        for (Path p : files) {
            if (!nfc(p.toString()).contains(pinMarker)) { out.add(p); continue; }
            String key = nfc(p.getParent().toString());
            Path cur = latestPin.get(key);
            if (cur == null || mtime(p) >= mtime(cur)) latestPin.put(key, p);
        }
        out.addAll(latestPin.values());
        return out;
    }

    private static long mtime(Path p) {
        try { return Files.getLastModifiedTime(p).toMillis(); } catch (Exception e) { return 0L; }
    }

    /** A result .xlsx (or .xls for GRIND) under a "...đo công đoạn trước.../<n>.THÁNG m/..." path, excluding the plan workbook.
     *  Normalizes to NFC first: macOS {@link Files#walk} yields NFD-decomposed Vietnamese diacritics, so a
     *  raw {@code contains("đo công đoạn trước")} (NFC literal) would match nothing and silently load 0 files. */
    static boolean isResultFile(Path p) {
        String fname = nfc(p.getFileName().toString());
        // skip Excel lock/temp files ("~$name.xlsx") and the plan workbook
        String full = nfc(p.toString());
        // legacy .xls is accepted only for the grinding phiếu (7.MÁY MÀI); every other parser is .xlsx-only
        boolean ok = fname.endsWith(".xlsx") || (fname.endsWith(".xls") && IpqcResultPath.machine(full).filter("GRIND"::equals).isPresent());
        if (!ok || fname.startsWith("~") || fname.startsWith("kế hoạch")) return false;
        return full.contains("đo công đoạn trước") && full.matches(".*\\d+\\.\\s*tháng.*");
    }

    private static String nfc(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
    }
}

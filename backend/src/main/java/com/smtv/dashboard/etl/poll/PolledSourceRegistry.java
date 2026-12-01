package com.smtv.dashboard.etl.poll;

import com.smtv.dashboard.etl.schedule.EtlProperties;
import com.smtv.dashboard.etl.schedule.EtlProperties.SourceConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Builds the final {@link PolledFileSource} list at startup by joining {@code smtv.etl.sources}
 *  config entries with the {@link IngestFnRegistry}. Misconfigured entries (blank folder, or no
 *  ingest function for the key) are skipped with a WARN — they never crash boot (fail loud, not
 *  fail fatal). */
@Component
public class PolledSourceRegistry {

    private static final Logger log = LoggerFactory.getLogger(PolledSourceRegistry.class);

    private final List<PolledFileSource> sources;

    public PolledSourceRegistry(EtlProperties props, IngestFnRegistry ingestFns) {
        List<PolledFileSource> list = new ArrayList<>();
        for (Map.Entry<String, SourceConfig> e : props.sources().entrySet()) {
            String key = e.getKey();
            SourceConfig c = e.getValue();
            if (c.folder() == null || c.folder().isBlank()) {
                log.warn("ETL source '{}' has no folder configured — skipping", key);
                continue;
            }
            IngestFn fn = ingestFns.get(key);
            if (fn == null) {
                log.warn("ETL source '{}' has no registered ingest function — skipping", key);
                continue;
            }
            list.add(new PolledFileSource(key, c.provider(), c.folder().trim(), c.glob(),
                c.dirInclude(), c.fileInclude(), fn));
        }
        this.sources = List.copyOf(list);
        log.info("ETL polling registered {} source(s): {}", sources.size(),
            sources.stream().map(PolledFileSource::sourceKey).toList());
    }

    public List<PolledFileSource> all() { return sources; }

    /** Source-key prefixes for the measurement verticals (IQC/OQC/IPQC). Keys are the
     *  {@code smtv.etl.sources.*} entry names, e.g. {@code "iqc-meas"}. */
    private static final List<String> MEASUREMENT_PREFIXES = List.of("iqc", "oqc", "ipqc");

    /** The OneDrive (cloud) provider id — its sources run on their own trigger (see below). */
    static final String ONEDRIVE_PROVIDER = "ONEDRIVE";

    static boolean isMeasurement(String sourceKey) {
        return MEASUREMENT_PREFIXES.stream().anyMatch(sourceKey::startsWith);
    }

    /** IPQC source keys (e.g. {@code "ipqc-plan"}, {@code "ipqc-result"}) — split onto their own
     *  trigger, see {@link #ipqcSources()}. */
    static boolean isIpqc(String sourceKey) {
        return sourceKey.startsWith("ipqc");
    }

    private static boolean isOnedrive(PolledFileSource s) {
        return ONEDRIVE_PROVIDER.equals(s.providerId());
    }

    /** OneDrive OQC sources (arrival + shipping) — polled on {@code poll-interval-seconds} but on their
     *  OWN Quartz trigger/thread. Kept separate from the LOCAL measurement group so the slow first-run
     *  delta crawl (a full tree enumeration before the delta cursor exists) can't block the fast
     *  IQC/IPQC polls that would otherwise be queued sequentially behind it in the same cycle. */
    public List<PolledFileSource> onedriveSources() {
        return sources.stream().filter(PolledSourceRegistry::isOnedrive).toList();
    }

    /** LOCAL IQC sources — polled on {@code poll-interval-seconds} (fast). Excludes the ONEDRIVE OQC
     *  sources ({@link #onedriveSources()}) and the LOCAL IPQC sources ({@link #ipqcSources()}), which
     *  each run on their own trigger so neither can head-of-line-block the IQC polls. */
    public List<PolledFileSource> measurementSources() {
        return sources.stream()
            .filter(s -> isMeasurement(s.sourceKey()) && !isIpqc(s.sourceKey()) && !isOnedrive(s))
            .toList();
    }

    /** LOCAL IPQC sources — polled on {@code poll-interval-seconds} (fast) but on their OWN Quartz
     *  trigger/thread, kept separate from the IQC measurement group so a slow IQC root listing can't
     *  head-of-line-block the IPQC polls (and vice versa). */
    public List<PolledFileSource> ipqcSources() {
        return sources.stream()
            .filter(s -> isIpqc(s.sourceKey()) && !isOnedrive(s))
            .toList();
    }

    /** Mold + Claim/BTCL sources — polled on {@code slow-poll-interval-seconds} (slow). Excludes any
     *  ONEDRIVE and any measurement (IQC/OQC/IPQC) source so the four groups partition {@link #all()}
     *  with no overlap. */
    public List<PolledFileSource> referenceSources() {
        return sources.stream()
            .filter(s -> !isMeasurement(s.sourceKey()) && !isOnedrive(s))
            .toList();
    }
}

package com.smtv.dashboard.etl.schedule;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

import java.util.List;
import java.util.Map;

/** ETL runtime config under {@code smtv.etl.*}. {@code pollingEnabled} is the master switch for the
 *  Quartz cron; {@code sources} maps a source key (e.g. {@code "oqc-meas"}) to where its files live;
 *  {@code onedrive} holds the OneDrive drive id (Graph auth lives in {@code smtv.graph.*}).
 *
 *  <p>Two poll cadences (grouping in {@link com.smtv.dashboard.etl.poll.PolledSourceRegistry}):
 *  {@code pollIntervalSeconds} drives the IQC/OQC/IPQC measurement sources (data arrives
 *  continuously), while {@code slowPollIntervalSeconds} drives the reference sources
 *  (Mold + Claim/BTCL) which change rarely — so they aren't re-listed every minute.
 *  {@code localWatermarkSkewSeconds} tolerates a file-server clock running behind the app clock when
 *  fast-skipping unchanged LOCAL files. */
@ConfigurationProperties(prefix = "smtv.etl")
public record EtlProperties(
    boolean pollingEnabled,
    int pollIntervalSeconds,
    int slowPollIntervalSeconds,
    String localFolder,
    OneDrive onedrive,
    Map<String, SourceConfig> sources,
    int localWatermarkSkewSeconds
) {
    public EtlProperties {
        if (pollIntervalSeconds <= 0) pollIntervalSeconds = 15;
        if (slowPollIntervalSeconds <= 0) slowPollIntervalSeconds = 300;
        if (localFolder == null || localFolder.isBlank()) localFolder = "./etl-inbox";
        if (onedrive == null) onedrive = new OneDrive(null);
        if (sources == null) sources = Map.of();
        if (localWatermarkSkewSeconds <= 0) localWatermarkSkewSeconds = 120;
    }

    /** The target OneDrive drive id (Graph auth itself now lives in smtv.graph.*). */
    public record OneDrive(String driveId) {}

    /** One watched source: which provider, which folder, which filename glob, optional
     *  {@code dirInclude} regexes (null/empty = off), and an optional {@code fileInclude} filename
     *  regex (null/blank = off). A file is ingested only when EVERY {@code dirInclude} pattern matches
     *  at least one of its path segments — used by deeply-nested recursive sources rooted high enough
     *  to span multiple years (e.g. IQC measurement under {@code 22. Kiểm tra đầu vào}, kept to files
     *  that are both under a {@code KẾT QUẢ KIỂM TRA NHẬP KHO} branch and a {@code THÁNG n} folder). The
     *  {@code fileInclude} regex is matched (whole-string, case-insensitive) against the FILENAME only,
     *  where the glob cannot express a constraint — e.g. requiring the OQC plan file to be exactly
     *  {@code ...Kế hoạch sản xuất tháng MM.YYYY.xls[xm]} so a draft/"- Copy" workbook is rejected. */
    public record SourceConfig(String provider, String folder, String glob, List<String> dirInclude, String fileInclude) {
        // A record with a SECOND constructor has no unambiguous bind constructor, so Spring Boot cannot
        // bind it — and it fails SILENTLY: the whole `sources` map comes back EMPTY, ETL polling then
        // registers 0 sources and nothing is ever ingested. Marking the canonical constructor
        // @ConstructorBinding tells the binder to use it (the convenience ctor below stays for tests).
        @ConstructorBinding
        public SourceConfig {
        }

        /** No filename-regex filter (fileInclude = null). */
        public SourceConfig(String provider, String folder, String glob, List<String> dirInclude) {
            this(provider, folder, glob, dirInclude, null);
        }
    }
}

package com.smtv.dashboard.etl.poll;

import com.smtv.dashboard.etl.access.DeltaResult;
import com.smtv.dashboard.etl.access.FileAccessProvider;
import com.smtv.dashboard.etl.access.FileAccessProviderRegistry;
import com.smtv.dashboard.etl.access.FileRef;
import com.smtv.dashboard.etl.audit.EtlDeltaCursor;
import com.smtv.dashboard.etl.audit.EtlDeltaCursorRepository;
import com.smtv.dashboard.etl.audit.EtlFileState;
import com.smtv.dashboard.etl.audit.EtlFileStateRepository;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.nio.file.FileSystems;
import java.nio.file.Path;
import java.nio.file.PathMatcher;
import java.nio.file.Paths;
import java.text.Normalizer;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/** Polls one {@link PolledFileSource}: list candidate files, skip those unchanged since the last
 *  {@code etl_file_state}, download + dispatch the rest into the vertical's ingest function, and
 *  record the outcome from the returned {@link EtlRunStatus}. Every failure is isolated so one bad
 *  file/source never aborts the cycle. */
@Service
public class FilePollingService {

    private static final Logger log = LoggerFactory.getLogger(FilePollingService.class);
    private static final String TRIGGER_POLL = "POLL";

    private final FileAccessProviderRegistry providers;
    private final EtlFileStateRepository fileStates;
    private final ObjectProvider<OneDriveDeltaLister> deltaLister;
    private final EtlDeltaCursorRepository cursors;
    private final LocalPollWatermark watermarks;

    public FilePollingService(FileAccessProviderRegistry providers, EtlFileStateRepository fileStates,
                              ObjectProvider<OneDriveDeltaLister> deltaLister, EtlDeltaCursorRepository cursors,
                              LocalPollWatermark watermarks) {
        this.providers = providers;
        this.fileStates = fileStates;
        this.deltaLister = deltaLister;
        this.cursors = cursors;
        this.watermarks = watermarks;
    }

    /** Poll every source, listing each distinct {@code (provider, folder)} root ONCE per cycle and
     *  fanning the result out to each source that shares it — so e.g. the three LOCAL sources rooted
     *  at {@code 22. Kiểm tra đầu vào} walk the growing share once, not three times. A list failure
     *  isolates to its own root's sources; one bad root never aborts the cycle. */
    public void pollAll(List<PolledFileSource> sources) {
        Map<ProviderFolder, List<PolledFileSource>> byRoot = new LinkedHashMap<>();
        for (PolledFileSource s : sources) {
            byRoot.computeIfAbsent(new ProviderFolder(s.providerId(), s.folder()), k -> new ArrayList<>())
                .add(s);
        }
        for (Map.Entry<ProviderFolder, List<PolledFileSource>> e : byRoot.entrySet()) {
            ProviderFolder root = e.getKey();
            FileAccessProvider provider;
            try {
                provider = providers.get(root.providerId());   // throws for an unregistered provider id
            } catch (Exception ex) {
                log.error("ETL poll: no provider '{}' — skipping {} source(s)", root.providerId(), e.getValue().size());
                continue;
            }

            if ("ONEDRIVE".equals(root.providerId())) {
                pollOneDriveDelta(root, e.getValue(), provider);
                continue;
            }

            // LOCAL/SMB root: capture the cycle start BEFORE listing (so a file written during the
            // walk is picked up next cycle). The watermark is keyed per SOURCE (not per root): sources
            // sharing this folder but polled on different cadences (e.g. fast iqc-meas + slow ph, both
            // under "22. Kiểm tra đầu vào") each keep their own mark, so the fast poller can't advance a
            // shared mark and starve the slow source.
            Instant cycleStart = watermarks.now();
            List<FileRef> files;
            try {
                files = provider.list(root.folder());
            } catch (Exception ex) {
                log.error("ETL poll: root '{}' (provider '{}') list failed ({}) — skipping {} source(s) this cycle",
                    root.folder(), root.providerId(), ex.getMessage(), e.getValue().size());
                continue;   // do NOT advance any watermark — re-evaluate this root next cycle
            }
            for (PolledFileSource s : e.getValue()) {
                Instant threshold = watermarks.thresholdOrNull(s.sourceKey());
                process(s, provider, files, threshold);
                watermarks.record(s.sourceKey(), cycleStart);
            }
        }
    }

    /** Delta-driven listing for an ONEDRIVE root: pulls only changed/deleted items since the stored
     *  cursor (or bootstraps a full enum on first run), dispatches changed files through the normal
     *  {@link #process} path, applies tombstone deletes, then advances the cursor. */
    private void pollOneDriveDelta(ProviderFolder root, List<PolledFileSource> sources, FileAccessProvider provider) {
        OneDriveDeltaLister lister = deltaLister.getIfAvailable();
        if (lister == null) {   // OneDrive not configured — should not happen (no ONEDRIVE sources then), guard anyway
            log.warn("ETL poll: ONEDRIVE root '{}' but no delta lister bean — skipping", root.folder());
            return;
        }
        DeltaResult result;
        try { result = lister.pull(root.providerId(), root.folder()); }
        catch (Exception ex) { log.warn("Delta pull failed for {}: {}", root.folder(), ex.toString()); return; }

        for (PolledFileSource s : sources) process(s, provider, result.changedFiles());

        // A DB fault here must not propagate out of pollAll's per-root loop and abort sibling roots
        // (e.g. LOCAL roots ordered after this ONEDRIVE one) — mirrors the isolation the LOCAL branch
        // gets from wrapping list() and the lister.pull() try/catch above.
        try {
            // deletedIds are files OR folders — deleteByDriveItemId is a no-op for a folder id.
            for (String deadId : result.deletedIds()) fileStates.deleteByDriveItemId(deadId);

            // Advance the cursor even if some files failed to parse. NOT holding it is deliberate: a
            // permanently-bad file would otherwise wedge the cursor and force a full re-enum every poll
            // (a ~6-min walk on the initial tree). Failed files (etag not persisted on FAILED) are
            // recovered by the nightly DeltaResyncJob's full re-enum — the approved backstop.
            if (result.newDeltaLink() != null) {
                EtlDeltaCursor cursor = cursors.findByProviderIdAndFolder(root.providerId(), root.folder())
                    .orElseGet(() -> new EtlDeltaCursor(root.providerId(), root.folder(),
                        result.folderItemId(), result.newDeltaLink()));
                cursor.setFolderItemId(result.folderItemId());
                cursor.setDeltaLink(result.newDeltaLink());
                cursors.save(cursor);
            }
        } catch (Exception ex) {
            log.warn("Delta delete/cursor-advance failed for {}: {}", root.folder(), ex.toString());
        }
    }

    /** Poll a single source (lists its folder, then processes). Never throws — logs and returns on
     *  any provider/file failure. */
    public void pollOne(PolledFileSource source) {
        FileAccessProvider provider;
        List<FileRef> files;
        try {
            provider = providers.get(source.providerId());
            files = provider.list(source.folder());
        } catch (Exception e) {
            log.error("ETL poll: source '{}' list failed ({}) — skipping this cycle",
                source.sourceKey(), e.getMessage());
            return;
        }
        process(source, provider, files);
    }

    /** Full-check variant (no watermark): every matched file gets the DB lookup. Used by the ONEDRIVE
     *  delta branch and by {@link #pollOne} (manual rescans are always thorough). */
    private void process(PolledFileSource source, FileAccessProvider provider, List<FileRef> files) {
        process(source, provider, files, null);
    }

    /** Filter an already-listed file set for one source (glob + temp-file + dirInclude), skip the
     *  unchanged, and download + dispatch the rest. When {@code threshold} is non-null (LOCAL
     *  incremental poll), a file not modified since the last poll is skipped BEFORE any DB lookup.
     *  Shared by {@link #pollAll} and {@link #pollOne}. */
    private void process(PolledFileSource source, FileAccessProvider provider, List<FileRef> files, Instant threshold) {
        // Normalize the glob to NFC so it matches NFC- or NFD-encoded filenames (macOS returns NFD;
        // Vietnamese-diacritic globs would otherwise never match on a non-Windows host).
        PathMatcher matcher = FileSystems.getDefault()
            .getPathMatcher("glob:" + Normalizer.normalize(source.glob(), Normalizer.Form.NFC));
        List<Pattern> dirIncludes = compileDirIncludes(source.dirInclude());
        Pattern fileInclude = compileFileInclude(source.fileInclude());
        int scanned = 0, skipped = 0, ingested = 0, failed = 0;
        for (FileRef f : files) {
            if (isTempFile(f.name())) continue;
            if (!matches(matcher, f.name())) continue;
            if (!nameMatches(fileInclude, f.name())) continue;
            if (!pathMatchesAll(dirIncludes, f.path())) continue;
            scanned++;
            if (threshold != null && f.lastModified() != null && !f.lastModified().isAfter(threshold)) {
                skipped++;   // not modified since the last poll — skip without a DB round-trip
                continue;
            }
            EtlFileState state;
            if (f.itemId() != null) {
                state = fileStates.findByDriveItemId(f.itemId()).orElse(null);
                if (state == null) {          // adopt a pre-existing path-keyed row (id was NULL)
                    state = fileStates.findByFilePath(f.path()).orElse(null);
                }
            } else {
                state = fileStates.findByFilePath(f.path()).orElse(null);
            }
            if (state != null && unchanged(state, f)) {
                // Heal a pre-delta-cutover row (adopted by path, driveItemId still NULL) even though
                // it's skipped as unchanged — otherwise a later rename of this file misses by id
                // (still NULL) AND by path (path changed), inserting a duplicate row instead of
                // updating in place. recordOutcome() does this heal for the ingested path; the
                // unchanged-skip path must do it too since it never reaches recordOutcome.
                if (f.itemId() != null && state.getDriveItemId() == null) {
                    state.setDriveItemId(f.itemId());
                    fileStates.save(state);
                }
                skipped++;
                continue;
            }
            try {
                byte[] bytes = provider.readBytes(f.path());
                EtlRunStatus status = source.ingestFn().ingest(bytes, f.path(), TRIGGER_POLL, null);
                boolean ok = recordOutcome(source, f, state, status);
                if (ok) ingested++; else failed++;
            } catch (Exception e) {
                failed++;
                log.error("ETL poll: file '{}' (source '{}') failed: {}",
                    f.path(), source.sourceKey(), e.getMessage());
            }
        }
        log.info("ETL poll '{}': scanned={} skipped={} ingested={} failed={}",
            source.sourceKey(), scanned, skipped, ingested, failed);
    }

    /** Match the glob against the file NAME (providers carry the locator in path, the name in name). */
    private boolean matches(PathMatcher matcher, String name) {
        return matcher.matches(Paths.get(Normalizer.normalize(lowerExtension(name), Normalizer.Form.NFC)));
    }

    /** Lower-case only the extension (the segment after the last dot) so a glob ending in a lower-case
     *  extension matches "ABC.XLSX" as well as "abc.xlsx". The name part keeps its case so name-scoped
     *  globs (e.g. "LỊCH HÀNG*") stay precise and never widen to unrelated files. */
    private static String lowerExtension(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0) return name;
        return name.substring(0, dot) + name.substring(dot).toLowerCase(Locale.ROOT);
    }

    /** Excel writes a {@code ~$name} lock file next to an open workbook; it matches the glob but is
     *  not a real workbook, so skip it (mirrors {@code OneDriveProvider.isWorkbook}). */
    private static boolean isTempFile(String name) {
        return name != null && name.startsWith("~$");
    }

    /** Compile the optional filename-include regex (null/blank → no filter), case-insensitively and
     *  NFC-normalized to mirror {@link #compileDirIncludes}. Matched whole-string against the file NAME
     *  in {@link #nameMatches} — a stricter filter than the glob can express (e.g. numeric MM.YYYY). */
    static Pattern compileFileInclude(String regex) {
        if (regex == null || regex.isBlank()) return null;
        return Pattern.compile(Normalizer.normalize(regex, Normalizer.Form.NFC),
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    }

    /** True when there is no filename filter, or the NFC-normalized name matches it (whole-string).
     *  NFC-normalizing the name lets a diacritic pattern match an NFD-encoded name (macOS/SMB). */
    static boolean nameMatches(Pattern fileInclude, String name) {
        if (fileInclude == null) return true;
        return fileInclude.matcher(Normalizer.normalize(name, Normalizer.Form.NFC)).matches();
    }

    /** Compile the dir-include regexes case-insensitively (NFC-normalized so a Vietnamese-diacritic
     *  pattern matches NFD-encoded names on macOS). Null/blank entries are dropped; empty → no filter. */
    static List<Pattern> compileDirIncludes(List<String> regexes) {
        if (regexes == null) return List.of();
        List<Pattern> out = new ArrayList<>();
        for (String r : regexes) {
            if (r == null || r.isBlank()) continue;
            out.add(Pattern.compile(Normalizer.normalize(r, Normalizer.Form.NFC),
                Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE));
        }
        return out;
    }

    /** True when EVERY pattern matches at least one path segment (AND across patterns, depth-
     *  independent within each). Empty list → no filter. Used to require e.g. both a
     *  {@code KẾT QUẢ KIỂM TRA NHẬP KHO} branch and a {@code THÁNG n} folder while spanning year folders. */
    static boolean pathMatchesAll(List<Pattern> patterns, String path) {
        if (patterns.isEmpty()) return true;
        List<String> segs = new ArrayList<>();
        for (Path seg : Paths.get(path)) {
            segs.add(Normalizer.normalize(seg.toString(), Normalizer.Form.NFC));
        }
        for (Pattern p : patterns) {
            boolean any = false;
            for (String s : segs) {
                if (p.matcher(s).matches()) { any = true; break; }
            }
            if (!any) return false;
        }
        return true;
    }

    /** Unchanged when the remote eTag matches; for local files (etag null) fall back to mtime+size. */
    private boolean unchanged(EtlFileState state, FileRef f) {
        if (state.getEtag() != null && f.etag() != null) {
            return state.getEtag().equals(f.etag());
        }
        return sameMtime(state.getLastMtime(), f.lastModified())
            && Objects.equals(state.getLastSize(), f.size());
    }

    /**
     * Compare mtimes at millisecond granularity. The filesystem reports nanosecond precision but the
     * persisted {@code last_mtime} round-trips through a Postgres {@code timestamp} (microseconds),
     * so an exact {@link java.time.Instant} equality would treat every poll as "changed" and
     * re-ingest the same file forever. Millisecond truncation survives the round-trip and is finer
     * than any meaningful file-edit cadence.
     */
    private static boolean sameMtime(java.time.Instant a, java.time.Instant b) {
        return a != null && b != null && a.toEpochMilli() == b.toEpochMilli();
    }

    /**
     * Record the dispatch outcome from the ingest function's returned status. On SUCCESS/PARTIAL,
     * record the new etag/mtime/size so the next poll skips the file. On FAILED, record the failure
     * WITHOUT the etag/mtime so the file is re-tried next cycle. Returns true on success.
     */
    boolean recordOutcome(PolledFileSource source, FileRef f, EtlFileState existing, EtlRunStatus status) {
        boolean success = status != null && status != EtlRunStatus.FAILED;

        EtlFileState state = existing != null ? existing : new EtlFileState();
        state.setDriveItemId(f.itemId());   // null for local (keyed by path), id for OneDrive
        state.setFilePath(f.path());        // keep path current so a rename updates in place
        if (existing == null) {
            state.setParserType(source.sourceKey());
        }
        if (success) {
            state.setEtag(f.etag());
            state.setLastMtime(f.lastModified());
            state.setLastSize(f.size());
            state.setLastStatus(status.name());
            state.setConsecutiveFails(0);
        } else {
            state.setLastStatus(EtlRunStatus.FAILED.name());
            state.setConsecutiveFails(state.getConsecutiveFails() + 1);
        }
        state.setLastProcessedAt(java.time.Instant.now());
        fileStates.save(state);
        return success;
    }

    /** Re-ingest a single already-tracked file path now, bypassing the unchanged-skip.
     *  Used by the manual rescan endpoint. Resolves the source by its key (= parserType). */
    public void forceRescan(EtlFileState state, PolledFileSource source) {
        try {
            FileAccessProvider provider = providers.get(source.providerId());
            byte[] bytes = provider.readBytes(state.getFilePath());
            EtlRunStatus status = source.ingestFn().ingest(bytes, state.getFilePath(), "MANUAL", null);
            // name is unused by recordOutcome; mtime/size/etag carry over from the tracked state.
            FileRef ref = new FileRef(state.getFilePath(), state.getFilePath(), state.getLastMtime(),
                state.getLastSize() == null ? 0L : state.getLastSize(), state.getEtag(), state.getDriveItemId());
            recordOutcome(source, ref, state, status);
        } catch (Exception e) {
            log.error("ETL manual rescan failed for {}: {}", state.getFilePath(), e.getMessage());
            throw new IllegalStateException("Rescan failed: " + e.getMessage(), e);
        }
    }
}

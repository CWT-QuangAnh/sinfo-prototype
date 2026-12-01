package com.smtv.dashboard.mold.ingest;

import com.smtv.dashboard.mold.entity.MoldRetiredLog;
import com.smtv.dashboard.mold.entity.MoldRetiredSheetState;
import com.smtv.dashboard.mold.entity.MoldRetiredUsage;
import com.smtv.dashboard.mold.ingest.model.MoldUsagePoint;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldFile;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldRow;
import com.smtv.dashboard.mold.repository.MoldRetiredLogRepository;
import com.smtv.dashboard.mold.repository.MoldRetiredSheetStateRepository;
import com.smtv.dashboard.mold.repository.MoldRetiredUsageRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/** Full-refresh the retired archive log from sheet 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG': delete the whole table
 *  then reinsert every parsed pair. The log has NO natural key, so re-ingest can't dedupe in place —
 *  wholesale replacement keeps repeated retirements (PR-032 ×4).
 *  GATED: the delete+reinsert runs ONLY when the sheet content actually changed. We fingerprint the
 *  parsed rows with a SHA-256 (per source file, in {@code mold_retired_sheet_state}); a re-ingest that
 *  hashes to the stored value SKIPS — so an edit to the active sheet, or a dev restart, no longer churns
 *  the log's ids/etl_run_id. The hash covers add/remove/EDIT (a row-count check would miss in-place edits).
 *  GUARD: an empty parse against a populated log is treated as suspicious and SKIPPED — a present-but-empty
 *  'KHUÔN HỦY' sheet must never silently wipe years of retirement history. */
@Component
public class MoldRetiredLogWriter {

    private final MoldRetiredLogRepository repo;
    private final MoldRetiredSheetStateRepository stateRepo;
    private final MoldRetiredUsageRepository usageRepo;

    public MoldRetiredLogWriter(MoldRetiredLogRepository repo, MoldRetiredSheetStateRepository stateRepo,
                                MoldRetiredUsageRepository usageRepo) {
        this.repo = repo;
        this.stateRepo = stateRepo;
        this.usageRepo = usageRepo;
    }

    /** Outcome of one retired-log refresh attempt — lets the caller skip a no-op or warn on the guard. */
    public enum Outcome { REFRESHED, SKIPPED_UNCHANGED, SKIPPED_EMPTY_GUARD, NO_SHEET }

    public record RefreshResult(int rows, Outcome outcome) {}

    @Transactional
    public RefreshResult refresh(ParsedMoldFile file, String sourceFilePath, Long etlRunId) {
        String hash = contentHash(file.rows());

        // GUARD: never let a present-but-empty sheet wipe a populated archive (fires before the hash gate).
        if (file.rows().isEmpty() && repo.count() > 0) {
            return new RefreshResult((int) repo.count(), Outcome.SKIPPED_EMPTY_GUARD);
        }

        // Skip only when the fingerprint matches AND the table still holds the recorded rows: a stale
        // state against an out-of-band-emptied log must self-heal by refreshing, not skip forever.
        MoldRetiredSheetState state = stateRepo.findBySourceFilePath(sourceFilePath).orElse(null);
        if (state != null && hash.equals(state.getContentHash()) && repo.count() == state.getRowCount()) {
            return new RefreshResult(state.getRowCount(), Outcome.SKIPPED_UNCHANGED);  // content unchanged
        }

        repo.deleteAllInBatch();
        List<MoldRetiredLog> rows = new ArrayList<>(file.rows().size());
        for (ParsedMoldRow r : file.rows()) {
            rows.add(toEntity(r, sourceFilePath, etlRunId));
        }
        repo.saveAll(rows);

        List<MoldRetiredUsage> usage = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) {
            Long logId = rows.get(i).getId();
            for (MoldUsagePoint p : file.rows().get(i).usagePoints()) {
                usage.add(toUsage(logId, p));
            }
        }
        usageRepo.saveAll(usage);

        MoldRetiredSheetState st = state != null ? state : new MoldRetiredSheetState();
        st.setSourceFilePath(sourceFilePath);
        st.setContentHash(hash);
        st.setRowCount(rows.size());
        stateRepo.save(st);

        return new RefreshResult(rows.size(), Outcome.REFRESHED);
    }

    private static MoldRetiredLog toEntity(ParsedMoldRow r, String sourceFilePath, Long etlRunId) {
        MoldRetiredLog e = new MoldRetiredLog();
        e.setStt(r.stt());
        e.setSupplierName(r.supplierName());
        e.setDrawingCode(r.drawingCode());
        e.setDrawingCodeAlt(r.drawingCodeAlt());
        e.setDesignChange(r.designChange());
        e.setPartName(r.partName());
        e.setModel(r.model());
        e.setPartType(r.partType());
        e.setAssetNo(r.assetNo());
        e.setCavCount(r.cavCount());
        e.setRandCavText(r.randCavText());
        e.setShotsCap(r.shotsCap());
        e.setPcsCap(r.pcsCap());
        e.setReceivedPcs(r.receivedPcs());
        e.setUsageRatio(r.usageRatio());
        e.setStatusText(r.statusText());
        e.setStatus(r.status());
        e.setSourceFilePath(sourceFilePath);
        e.setSourceRowIndex(r.topRowIndex());
        e.setEtlRunId(etlRunId);
        return e;
    }

    private static MoldRetiredUsage toUsage(Long logId, MoldUsagePoint p) {
        MoldRetiredUsage u = new MoldRetiredUsage();
        u.setRetiredLogId(logId);
        u.setPeriodYear(p.periodYear());
        u.setPeriodMonth(p.periodMonth());
        u.setDeliveredPcs(p.deliveredPcs());
        u.setCumulativeRatio(p.cumulativeRatio());
        return u;
    }

    /** SHA-256 over the retired rows in parse order. Covers the 17 DATA fields (not source_row_index, a
     *  pure traceability hint) so a reorder without data change still hashes equal. */
    private static String contentHash(List<ParsedMoldRow> rows) {
        StringBuilder sb = new StringBuilder();
        for (ParsedMoldRow r : rows) {
            sb.append(String.join("|",
                String.valueOf(r.stt()),
                nz(r.supplierName()), nz(r.drawingCode()), nz(r.drawingCodeAlt()), nz(r.designChange()),
                nz(r.partName()), nz(r.model()), nz(r.partType()), nz(r.assetNo()),
                String.valueOf(r.cavCount()), nz(r.randCavText()),
                String.valueOf(r.shotsCap()), String.valueOf(r.pcsCap()), String.valueOf(r.receivedPcs()),
                String.valueOf(r.usageRatio()), nz(r.statusText()), nz(r.status())));
            for (MoldUsagePoint p : r.usagePoints()) {
                sb.append('|').append(p.periodYear()).append(':').append(p.periodMonth())
                  .append('=').append(p.deliveredPcs()).append('/').append(p.cumulativeRatio());
            }
            sb.append('\n');
        }
        return sha256(sb.toString());
    }

    private static String nz(String s) { return s == null ? "" : s; }

    private static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) { throw new IllegalStateException("SHA-256 unavailable", e); }
    }
}

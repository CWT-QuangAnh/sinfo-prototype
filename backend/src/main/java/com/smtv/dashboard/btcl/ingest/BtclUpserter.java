package com.smtv.dashboard.btcl.ingest;

import com.smtv.dashboard.btcl.entity.BtclIncident;
import com.smtv.dashboard.btcl.ingest.model.ParsedBtclFile;
import com.smtv.dashboard.btcl.ingest.model.ParsedBtclRow;
import com.smtv.dashboard.btcl.repository.BtclIncidentRepository;
import com.smtv.dashboard.etl.source.SourceYear;
import com.smtv.dashboard.master.supplier.service.SupplierResolver;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Idempotent row-keyed upsert into btcl_incident (natural key &lt;type&gt;#&lt;year&gt;#&lt;stt&gt;,
 *  hash skip) plus a path-scoped sync-delete so the DB mirrors the workbook. The year comes from the
 *  file's {@code Năm <yyyy>} folder ({@link SourceYear}) because STT restarts at 1 every year. */
@Component
public class BtclUpserter {
    private final BtclIncidentRepository repo;
    private final SupplierResolver supplierResolver;

    public BtclUpserter(BtclIncidentRepository repo, SupplierResolver supplierResolver) {
        this.repo = repo;
        this.supplierResolver = supplierResolver;
    }

    @Transactional
    public BtclUpsertStats upsert(ParsedBtclFile file, String sourceFilePath, Long etlRunId) {
        int upserted = 0, skipped = 0;
        List<String> parsedKeys = new ArrayList<>(file.rows().size());
        String year = SourceYear.of(sourceFilePath);
        Set<String> keysThisRun = new HashSet<>();
        for (ParsedBtclRow r : file.rows()) {
            String base = r.type() + "#" + year + "#"
                + (r.stt() != null ? r.stt() : "R" + r.rowIndex());
            // STT is hand-typed and restarts when a new month's block is appended to a table, so the
            // same number appears twice in one file. Give the repeats their own key — sharing one
            // would silently collapse two real incidents into the last row written.
            String naturalKey = base;
            for (int dup = 2; !keysThisRun.add(naturalKey); dup++) naturalKey = base + "#" + dup;
            parsedKeys.add(naturalKey);
            String rowHash = sha256(naturalKey + "|" + fields(r));
            BtclIncident e = repo.findByNaturalKey(naturalKey).orElseGet(BtclIncident::new);
            // Skip an unchanged row only once its supplier FK is settled — so a row that pre-dates the
            // FK (backfill left it NULL) still gets healed on a re-ingest even though its hash matches.
            boolean supplierLinkSettled = e.getSupplierId() != null
                || r.supplierName() == null || r.supplierName().isBlank();
            if (e.getId() != null && rowHash.equals(e.getSourceRowHash()) && supplierLinkSettled) {
                // Re-point a skipped row at the file that currently owns it (the workbook moved), else
                // it would fall outside every later sync-delete scope and could never be removed.
                if (!sourceFilePath.equals(e.getSourceFilePath())) {
                    e.setSourceFilePath(sourceFilePath);
                    repo.save(e);
                }
                skipped++; continue;
            }
            e.setType(r.type());
            e.setStt(r.stt());
            e.setPartCode(r.partCode());
            e.setPartName(r.partName());
            e.setDefectName(r.defectName());
            e.setSupplierName(r.supplierName());
            e.setSupplierId(supplierResolver.resolveOrCreate(r.supplierName()));
            e.setDefectCategory(r.category());
            e.setOccurredOn(r.occurredOn());
            e.setLotNoRaw(r.lotNoRaw());
            e.setRateText(r.rateText());
            e.setEvaluation(r.evaluation());
            e.setOrigin(r.origin());
            e.setOccurrenceCount(r.occurrenceCount());
            e.setMonthTotal(r.monthTotal());
            e.setYearTotal(r.yearTotal());
            e.setSourceFilePath(sourceFilePath);
            e.setNaturalKey(naturalKey);
            e.setSourceRowHash(rowHash);
            e.setEtlRunId(etlRunId);
            repo.save(e);
            upserted++;
        }
        // Sync-mirror, scoped to the tables this run could actually read: rows the file used to carry
        // but no longer does were deleted in Excel. Safe on an empty parse (BtclParser throws — run
        // FAILED, upsert never reached — when the sheet or the BTCL title is missing).
        int deleted = file.tables().isEmpty() ? 0
            : parsedKeys.isEmpty()
                ? repo.deleteAllRowsOfTables(sourceFilePath, file.tables())
                : repo.deleteStaleRows(sourceFilePath, file.tables(), parsedKeys);
        return new BtclUpsertStats(upserted, skipped, deleted);
    }

    private static String fields(ParsedBtclRow r) {
        return String.join("|",
            nz(r.partCode()), nz(r.partName()), nz(r.defectName()), nz(r.supplierName()),
            nz(r.category()), String.valueOf(r.occurredOn()), nz(r.lotNoRaw()), nz(r.rateText()),
            nz(r.evaluation()), nz(r.origin()), String.valueOf(r.occurrenceCount()),
            String.valueOf(r.monthTotal()), String.valueOf(r.yearTotal()));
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

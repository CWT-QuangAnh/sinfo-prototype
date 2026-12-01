package com.smtv.dashboard.mold.ingest;

import com.smtv.dashboard.mold.entity.MoldLifespan;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldFile;
import com.smtv.dashboard.mold.ingest.model.ParsedMoldRow;
import com.smtv.dashboard.mold.repository.MoldRepository;
import com.smtv.dashboard.iqc.ingest.gate.IqcComponentRegistryGate;
import com.smtv.dashboard.master.supplier.service.SupplierResolver;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Idempotent row-keyed upsert into mold_lifespans, one row per mold pair, keyed by a path-INDEPENDENT
 * natural key MOLD#&lt;drawingCode&gt;#&lt;assetNo&gt;#&lt;stt&gt; (mirrors ClaimUpserter / OqcArrivalUpserter);
 * a blank component falls back to the top row index. The STT is part of the key because a RENEWED mold
 * repeats its predecessor's (drawingCode, assetNo) and only its STT tells them apart — keying without it
 * let the renew overwrite the worn-out mold, dropping it (and its EXPIRED status) from the dashboard.
 * For each row: find by natural key; if its content hash is unchanged, skip; else update-or-insert in
 * place. Because identity is the natural key (not source_file_path), the same workbook re-ingested under
 * a different path updates the one row — no unique-constraint collision, no double-count.
 * Accepted limitation (same as arrivals/claims): a mold removed from a later export lingers as an orphan.
 */
@Component
public class MoldUpserter {

    private static final String SRC = "MOLD";

    private final MoldRepository repo;
    private final SupplierResolver supplierResolver;
    private final IqcComponentRegistryGate registryGate;

    public MoldUpserter(MoldRepository repo, SupplierResolver supplierResolver,
                        IqcComponentRegistryGate registryGate) {
        this.repo = repo;
        this.supplierResolver = supplierResolver;
        this.registryGate = registryGate;
    }

    @Transactional
    public MoldUpsertStats upsert(ParsedMoldFile file, String sourceFilePath, Long etlRunId) {
        int upserted = 0, skipped = 0;
        java.util.Set<String> presentKeys = new java.util.HashSet<>();
        for (ParsedMoldRow r : file.rows()) {
            String naturalKey = String.join("#", SRC, r.drawingCode(), disc(r.assetNo(), r),
                disc(r.stt() == null ? null : String.valueOf(r.stt()), r));
            presentKeys.add(naturalKey);   // mark present even if hash-skipped, so sweep won't delete it
            if (!registryGate.isRegistered(r.drawingCode(), r.supplierName())) {
                skipped++;                 // unregistered → not written; key already protected above (D1)
                continue;
            }
            String rowHash = sha256(naturalKey + "|" + fields(r));

            MoldLifespan m = repo.findByNaturalKey(naturalKey).orElseGet(MoldLifespan::new);
            // Skip an unchanged row only once its supplier FK is settled — a row that pre-dates the FK
            // (backfilled NULL) still heals on re-ingest even though its content hash matches.
            boolean supplierLinkSettled = m.getSupplierId() != null
                || r.supplierName() == null || r.supplierName().isBlank();
            if (m.getId() != null && rowHash.equals(m.getSourceRowHash()) && supplierLinkSettled) {
                skipped++;          // unchanged since last ingest → idempotent no-op for this row
                continue;
            }
            m.setStt(r.stt());
            m.setSupplierName(r.supplierName());
            m.setSupplierId(supplierResolver.resolveOrCreate(r.supplierName()));
            m.setDrawingCode(r.drawingCode());
            m.setDrawingCodeAlt(r.drawingCodeAlt());
            m.setDesignChange(r.designChange());
            m.setPartName(r.partName());
            m.setModel(r.model());
            m.setPartType(r.partType());
            m.setAssetNo(r.assetNo());
            m.setCavCount(r.cavCount());
            m.setRandCavText(r.randCavText());
            m.setShotsCap(r.shotsCap());
            m.setPcsCap(r.pcsCap());
            m.setReceivedPcs(r.receivedPcs());
            m.setUsageRatio(r.usageRatio());
            m.setStatusText(r.statusText());
            m.setStatus(r.status());
            m.setSourceFilePath(sourceFilePath);
            m.setNaturalKey(naturalKey);
            m.setSourceRowHash(rowHash);
            m.setEtlRunId(etlRunId);
            repo.save(m);
            upserted++;
        }
        return new MoldUpsertStats(upserted, skipped, presentKeys);
    }

    /** Delete every active mold whose natural key is NOT in {@code presentKeys} (rows that vanished from
     *  UPDATE MOLD). GUARD: empty set is a no-op so a failed/empty parse can never wipe the table. */
    @Transactional
    public int sweepExcept(java.util.Set<String> presentKeys) {
        if (presentKeys == null || presentKeys.isEmpty()) return 0;
        return repo.deleteByNaturalKeyNotIn(presentKeys);
    }

    /** One component of the natural key, falling back to the row position when the file leaves it blank. */
    private static String disc(String value, ParsedMoldRow r) {
        return value != null && !value.isBlank() ? value : "R" + r.topRowIndex();
    }

    private static String fields(ParsedMoldRow r) {
        return String.join("|",
            String.valueOf(r.stt()),
            nz(r.supplierName()), nz(r.drawingCode()), nz(r.drawingCodeAlt()), nz(r.designChange()),
            nz(r.partName()), nz(r.model()), nz(r.partType()), nz(r.assetNo()),
            String.valueOf(r.cavCount()), nz(r.randCavText()),
            String.valueOf(r.shotsCap()), String.valueOf(r.pcsCap()), String.valueOf(r.receivedPcs()),
            String.valueOf(r.usageRatio()), nz(r.statusText()), nz(r.status()));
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

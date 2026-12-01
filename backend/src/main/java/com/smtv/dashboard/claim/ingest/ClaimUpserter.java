package com.smtv.dashboard.claim.ingest;

import com.smtv.dashboard.claim.entity.CustomerComplaint;
import com.smtv.dashboard.claim.ingest.model.ParsedClaimFile;
import com.smtv.dashboard.claim.ingest.model.ParsedClaimRow;
import com.smtv.dashboard.claim.repository.ClaimRepository;
import com.smtv.dashboard.etl.source.SourceYear;
import com.smtv.dashboard.master.customer.service.CustomerResolver;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/**
 * Idempotent row-keyed upsert into customer_complaints (natural key CLAIM#&lt;year&gt;#&lt;stt&gt;,
 * hash skip). Mirrors OqcArrivalUpserter.
 * The year comes from the file's {@code Năm <yyyy>} folder ({@link SourceYear}) because STT restarts
 * at 1 in every year's workbook. Key assumption: STT is unique across the whole sheet within one year;
 * if a future export restarts STT numbering per category, the key scheme must be revisited.
 * A path-scoped sync-delete then mirrors the file: a row removed in Excel (or one whose key shifted,
 * e.g. a no-STT row keyed CLAIM#R&lt;rowIndex&gt; that later gains an STT) is dropped, not orphaned.
 */
@Component
public class ClaimUpserter {

    private final ClaimRepository repo;
    private final CustomerResolver customerResolver;

    public ClaimUpserter(ClaimRepository repo, CustomerResolver customerResolver) {
        this.repo = repo;
        this.customerResolver = customerResolver;
    }

    @Transactional
    public ClaimUpsertStats upsert(ParsedClaimFile file, String sourceFilePath, Long etlRunId) {
        int upserted = 0, skipped = 0;
        List<String> parsedKeys = new ArrayList<>(file.rows().size());
        String year = SourceYear.of(sourceFilePath);
        for (ParsedClaimRow r : file.rows()) {
            String naturalKey = "CLAIM#" + year + "#" + (r.stt() != null ? r.stt() : "R" + r.rowIndex());
            parsedKeys.add(naturalKey);
            String rowHash = sha256(naturalKey + "|" + fields(r));
            CustomerComplaint c = repo.findByNaturalKey(naturalKey).orElseGet(CustomerComplaint::new);
            // Hash-skip an unchanged row — but still heal a row that has a customer name yet no FK (pre-FK
            // data, or backfilled before its customer existed in master) so the master link converges.
            // A blank-name row legitimately has no FK, so it settles and is not reprocessed forever.
            boolean customerLinkSettled = c.getCustomerId() != null
                || r.customerName() == null || r.customerName().isBlank();
            if (c.getId() != null && rowHash.equals(c.getSourceRowHash()) && customerLinkSettled) {
                // Re-point a skipped row at the file that currently owns it (the workbook moved, e.g.
                // dev fixture → polled folder). Without this the row would sit outside every later
                // sync-delete scope and could never be removed again.
                if (!sourceFilePath.equals(c.getSourceFilePath())) {
                    c.setSourceFilePath(sourceFilePath);
                    repo.save(c);
                }
                skipped++; continue;
            }
            c.setStt(r.stt());
            c.setCategory(r.category());
            c.setProductCode(r.productCode());
            c.setCustomerPartCode(r.customerPartCode());
            c.setDefectName(r.defectName());
            c.setCustomerName(r.customerName());
            c.setCustomerId(customerResolver.resolveOrCreate(r.customerName()));
            c.setOccurredDate(r.occurredDate());
            c.setLotNo(r.lotNo());
            c.setDefectRateText(r.rateText());
            c.setDefectRateNum(r.rateNum());
            c.setDefectRateDen(r.rateDen());
            c.setOccurrenceCount(r.occurrenceCount());
            c.setTotalMonth(r.totalMonth());
            c.setTotalYear(r.totalYear());
            c.setSourceFilePath(sourceFilePath);
            c.setNaturalKey(naturalKey);
            c.setSourceRowHash(rowHash);
            c.setEtlRunId(etlRunId);
            repo.save(c);
            upserted++;
        }
        // Sync-mirror: rows this file used to carry but no longer does were deleted in Excel. Safe to
        // run on an empty parse — ClaimParser throws (→ run FAILED, upsert never reached) when the
        // sheet or header is missing, so reaching here with zero rows means the table really is empty.
        int deleted = parsedKeys.isEmpty()
            ? repo.deleteBySourceFilePath(sourceFilePath)
            : repo.deleteBySourceFilePathAndNaturalKeyNotIn(sourceFilePath, parsedKeys);
        return new ClaimUpsertStats(upserted, skipped, deleted);
    }

    private static String fields(ParsedClaimRow r) {
        return String.join("|",
            nz(r.category()), nz(r.productCode()), nz(r.customerPartCode()), nz(r.defectName()),
            nz(r.customerName()), String.valueOf(r.occurredDate()), nz(r.lotNo()), nz(r.rateText()),
            String.valueOf(r.rateNum()), String.valueOf(r.rateDen()),
            String.valueOf(r.occurrenceCount()), String.valueOf(r.totalMonth()), String.valueOf(r.totalYear()));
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

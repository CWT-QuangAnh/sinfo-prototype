package com.smtv.dashboard.oqc.ingest;

import com.smtv.dashboard.master.oqcproduct.repository.OqcProductRepository;
import com.smtv.dashboard.oqc.entity.OqcArrival;
import com.smtv.dashboard.oqc.ingest.model.ParsedOqcArrivalRow;
import com.smtv.dashboard.oqc.repository.OqcArrivalRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Idempotently writes one parsed File-1 production plan into {@code oqc_arrivals}, per row, keyed by
 * the path-INDEPENDENT business key {@code OQC_PLAN#lineCode#proDate#drawingNo[#proPlanNo]} (drawingNo = the
 * registered Mã linh kiện). Only rows whose DRAWING No. matches an ACTIVE oqc_products.component_code
 * are stored — the rest are dropped (unregistered). Because the key is content-based (not positional),
 * a re-export that shifts rows keeps stable keys; the path-scoped sync-delete then mirrors the file.
 */
@Component
public class OqcArrivalUpserter {

    private static final Logger log = LoggerFactory.getLogger(OqcArrivalUpserter.class);
    private static final String SRC = "OQC_PLAN";

    private final OqcArrivalRepository repo;
    private final OqcProductRepository oqcProductRepo;

    public OqcArrivalUpserter(OqcArrivalRepository repo, OqcProductRepository oqcProductRepo) {
        this.repo = repo;
        this.oqcProductRepo = oqcProductRepo;
    }

    @Transactional
    public OqcArrivalUpsertStats upsert(List<ParsedOqcArrivalRow> rows, String sourceFilePath, Long etlRunId) {
        int upserted = 0, skipped = 0, unregistered = 0;
        List<String> parsedKeys = new ArrayList<>(rows.size());
        Set<String> seen = new HashSet<>();
        for (ParsedOqcArrivalRow r : rows) {
            // Registry gate: DRAWING No. must be a registered Mã linh kiện (oqc_products.component_code).
            if (oqcProductRepo.findActiveByComponentCode(r.drawingNo()).isEmpty()) {
                unregistered++;
                continue;
            }
            String naturalKey = naturalKey(r);
            if (!seen.add(naturalKey)) {
                log.warn("OQC plan: duplicate natural key {} within one parse — later row overwrites earlier",
                    naturalKey);
            }
            parsedKeys.add(naturalKey);
            String rowHash = sha256(naturalKey + "|" + fields(r));

            OqcArrival a = repo.findByNaturalKey(naturalKey).orElseGet(OqcArrival::new);
            if (a.getId() != null && rowHash.equals(a.getSourceRowHash())) {
                skipped++;
                continue;
            }
            a.setLineCode(r.lineCode());
            a.setProPlanNo(r.proPlanNo());
            a.setDrawingNo(r.drawingNo());
            a.setVer(r.ver());
            a.setModel(r.model());
            a.setCustomerPartNo(r.customerPartNo());
            a.setCustomerCode(r.customerCode());
            a.setDeliveryDate(r.deliveryDate());
            a.setProDate(r.proDate());
            a.setProQty(r.proQty());
            a.setKetQua(r.ketQua());
            a.setSourceFilePath(sourceFilePath);
            a.setNaturalKey(naturalKey);
            a.setSourceRowHash(rowHash);
            a.setEtlRunId(etlRunId);
            repo.save(a);
            upserted++;
        }
        int deleted = parsedKeys.isEmpty() ? 0
            : repo.deleteBySourceFilePathAndNaturalKeyNotIn(sourceFilePath, parsedKeys);
        return new OqcArrivalUpsertStats(upserted, skipped, deleted, unregistered);
    }

    /** {@code OQC_PLAN#line#proDate#drawingNo[#proPlanNo]}. The Pro. Plan No. (W-number) is part of
     *  the key because one Line can run the same Mã linh kiện twice on one day as two separate orders
     *  (2026-11-17 CLUTCH Line 1: W000057057 Ver DB + W000057058 Ver CA, both D22A15051013) — without
     *  it the second row overwrote the first and the plan showed one code too few. A blank plan no.
     *  keeps the old 4-part key. */
    private static String naturalKey(ParsedOqcArrivalRow r) {
        String base = String.join("#", SRC, r.lineCode(), String.valueOf(r.proDate()), r.drawingNo());
        String plan = r.proPlanNo() == null ? "" : r.proPlanNo().trim();
        return plan.isEmpty() ? base : base + "#" + plan;
    }

    private static String fields(ParsedOqcArrivalRow r) {
        return String.join("|",
            nz(r.proPlanNo()), nz(r.drawingNo()), nz(r.ver()), nz(r.model()),
            nz(r.customerPartNo()), nz(r.customerCode()),
            String.valueOf(r.deliveryDate()), String.valueOf(r.proDate()),
            String.valueOf(r.proQty()), nz(r.ketQua()));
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

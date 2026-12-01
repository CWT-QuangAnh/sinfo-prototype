package com.smtv.dashboard.iqc.ingest;

import com.smtv.dashboard.iqc.entity.IqcArrival;
import com.smtv.dashboard.iqc.ingest.gate.IqcComponentRegistryGate;
import com.smtv.dashboard.iqc.ingest.model.ParsedArrivalRow;
import com.smtv.dashboard.iqc.repository.IqcArrivalRepository;
import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Idempotently upserts arrival lines into {@code iqc_arrivals}, keyed by (sourceMonth, stt).
 * Supplier/component are resolved best-effort and left null when unresolved — a row is NEVER
 * rejected for an unknown supplier/component (this is the behavior change vs the old schedule
 * path, and the reason real data now shows). A row whose {@code source_row_hash} is unchanged
 * is skipped, so re-polling the same file does not duplicate or churn rows.
 *
 * <p>The write is a sync-mirror of the workbook: rows of the same (month, file) that are no longer in
 * the parse are deleted, so a line removed in Excel — or a blank-STT line whose positional synthetic
 * STT shifted — cannot linger and inflate KẾ HOẠCH. The keep-set is every PARSED row, deliberately
 * INCLUDING rows the registry gate rejects: the gate is prospective (decision D1), so deactivating a
 * Mã linh kiện must never delete existing history. This differs from {@code OqcArrivalUpserter}, whose
 * keep-set holds registered rows only.
 */
@Component
public class IqcArrivalUpserter {

    public record Stats(int upserted, int skipped, int deleted) {}

    private final IqcArrivalRepository repo;
    private final ComponentRepository componentRepo;
    private final SupplierRepository supplierRepo;
    private final IqcComponentRegistryGate registryGate;

    public IqcArrivalUpserter(IqcArrivalRepository repo, ComponentRepository componentRepo,
                              SupplierRepository supplierRepo, IqcComponentRegistryGate registryGate) {
        this.repo = repo;
        this.componentRepo = componentRepo;
        this.supplierRepo = supplierRepo;
        this.registryGate = registryGate;
    }

    @Transactional
    public Stats upsertAll(String sourceMonth, List<ParsedArrivalRow> rows, String filePath, Long etlRunId) {
        int up = 0, skip = 0, unregistered = 0;
        Set<Integer> parsedStts = new HashSet<>(rows.size());
        for (ParsedArrivalRow r : rows) {
            parsedStts.add(r.stt());   // keep-set is PRE-gate — see the class javadoc (decision D1)
            if (!registryGate.isRegistered(r.drawingCode(), r.supplierName())) {
                unregistered++;
                continue;   // prospective gate: unregistered arrival lines are not written
            }
            String hash = rowHash(sourceMonth, r);
            IqcArrival a = repo.findBySourceMonthAndStt(sourceMonth, r.stt()).orElseGet(IqcArrival::new);
            if (a.getId() != null && hash.equals(a.getSourceRowHash())) {
                skip++;
                continue;
            }

            a.setSourceMonth(sourceMonth);
            a.setStt(r.stt());
            a.setAxNumber(r.axNumber());
            a.setOrderNo(r.orderNo());
            a.setDrawingCode(r.drawingCode());
            a.setDrawingRev(r.drawingRev());
            a.setDescription(r.description());
            a.setSupplierName(r.supplierName());
            a.setComponentId(resolveComponent(r.drawingCode()));
            a.setSupplierId(resolveSupplier(r.supplierName()));
            a.setIssuedDate(r.issuedDate());
            a.setDeliveryDate(r.deliveryDate());
            a.setPlanReceiveDate(r.planReceiveDate());
            a.setActualReceiveDate(r.actualReceiveDate());
            a.setRequiredDate(r.requiredDate());
            a.setQtyPlan(r.qtyPlan());
            a.setQtyActual(r.qtyActual());
            a.setQcConfirm(r.qcConfirm());
            a.setQuality(r.quality());
            a.setInspectionLevel(r.inspectionLevel());
            a.setIdNo(r.idNo());
            a.setDataExport(r.dataExport());
            a.setNote(r.note());
            a.setSourceFilePath(filePath);
            a.setSourceRowHash(hash);
            a.setEtlRunId(etlRunId);
            repo.save(a);
            up++;
        }
        if (unregistered > 0) {
            // fail-loud: unregistered rows are dropped on purpose; make the count visible
            LoggerFactory.getLogger(IqcArrivalUpserter.class)
                .info("IQC arrival: skipped {} unregistered row(s) for {}", unregistered, filePath);
        }
        int deleted = parsedStts.isEmpty() ? 0
            : repo.deleteBySourceMonthAndPathAndSttNotIn(sourceMonth, filePath, parsedStts);
        return new Stats(up, skip, deleted);
    }

    private Long resolveComponent(String code) {
        if (code == null) return null;
        return componentRepo.findByCode(code).map(c -> c.getId()).orElse(null);
    }

    private Long resolveSupplier(String name) {
        if (name == null) return null;
        return supplierRepo.findByCode(name).map(s -> s.getId())
            .or(() -> supplierRepo.findByNameVi(name).map(s -> s.getId()))
            .or(() -> supplierRepo.findByNameJaTrimIgnoreCase(name).map(s -> s.getId()))
            .orElse(null);
    }

    private static String rowHash(String month, ParsedArrivalRow r) {
        return sha256(month + "|" + r.toString());
    }

    private static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

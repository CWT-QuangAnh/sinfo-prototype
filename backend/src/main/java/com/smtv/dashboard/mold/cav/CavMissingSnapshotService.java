package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import com.smtv.dashboard.mold.cav.entity.CavMissingEvent;
import com.smtv.dashboard.mold.repository.MoldRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Materializes "Mã thiếu CAV" per inspection event into iqc_cav_missing_event.
 * Current month is recomputed live each call; elapsed months are sealed once (frozen) and never
 * recomputed, so a later mold/spec change cannot rewrite history (R1). Gated on mold data (R6).
 */
@Service
public class CavMissingSnapshotService {

    private static final Logger log = LoggerFactory.getLogger(CavMissingSnapshotService.class);

    private final CavSpecCatalog catalog;
    private final IqcMeasurementRepository measRepo;
    private final MoldRepository moldRepo;
    private final CavMissingEventRepository repo;
    private final SupplierRepository supplierRepo;

    public CavMissingSnapshotService(CavSpecCatalog catalog, IqcMeasurementRepository measRepo,
                                     MoldRepository moldRepo, CavMissingEventRepository repo,
                                     SupplierRepository supplierRepo) {
        this.catalog = catalog;
        this.measRepo = measRepo;
        this.moldRepo = moldRepo;
        this.repo = repo;
        this.supplierRepo = supplierRepo;
    }

    /** {@code @Transactional} is required here (not only on {@link #refreshAsOf}): callers invoke
     *  {@code refresh()}, whose call to {@code refreshAsOf} is a self-invocation that bypasses the
     *  proxy — so the @Modifying deletes inside need this method to open the transaction. */
    @Transactional
    public void refresh() { refreshAsOf(LocalDate.now()); }

    @Transactional
    public void refreshAsOf(LocalDate today) {
        if (moldRepo.count() == 0) {
            log.warn("CAV snapshot skipped: mold_lifespans is empty (R6 gate) — molds must ingest first");
            return;
        }
        Map<CavSpecCatalog.CodeSupplier, CavSpecCatalog.DrawingSpec> defined = catalog.definedByCodeSupplier();
        YearMonth current = YearMonth.from(today);
        String currentYm = current.toString();

        // current month — always recomputed (live)
        repo.deleteByPeriodYm(currentYm);
        repo.saveAll(buildRows(current, defined, false));

        // elapsed months — seal once (backfill + rollover), immutable thereafter
        for (String ym : measRepo.distinctMonthsWithCavLots()) {
            if (ym.compareTo(currentYm) >= 0) continue;
            if (repo.existsByPeriodYmAndFrozenTrue(ym)) continue;   // already sealed → durable
            repo.deleteByPeriodYm(ym);
            repo.saveAll(buildRows(YearMonth.parse(ym), defined, true));
        }
    }

    private List<CavMissingEvent> buildRows(YearMonth ym, Map<CavSpecCatalog.CodeSupplier, CavSpecCatalog.DrawingSpec> defined, boolean frozen) {
        LocalDate start = ym.atDay(1);
        LocalDate nextStart = ym.plusMonths(1).atDay(1);

        Map<Long, Set<Integer>> measuredByLot = new HashMap<>();
        for (Object[] r : measRepo.measuredCavitiesByLotBetween(start, nextStart)) {
            measuredByLot.computeIfAbsent(((Number) r[0]).longValue(), k -> new HashSet<>())
                         .add(((Number) r[1]).intValue());
        }

        // Suppliers are few — one findAll() gives an id→code map to stamp the snapshot with the code.
        Map<Long, String> codeBySupplierId = supplierRepo.findAll().stream()
                .filter(s -> s.getCode() != null)
                .collect(Collectors.toMap(Supplier::getId, Supplier::getCode, (a, b) -> a));

        Instant now = Instant.now();
        List<CavMissingEvent> out = new ArrayList<>();
        for (Object[] r : measRepo.cavLotsBetween(start, nextStart)) {
            long lotId = ((Number) r[0]).longValue();
            String code = (String) r[1];
            LocalDate inspDate = ((java.sql.Date) r[2]).toLocalDate();  // native Object[] returns java.sql.Date
            String lotNo = (String) r[3];
            Long etlRunId = r[4] == null ? null : ((Number) r[4]).longValue();
            long supplierId = ((Number) r[5]).longValue();             // iqc_lots.supplier_id is NOT NULL

            CavSpecCatalog.DrawingSpec spec = defined.get(new CavSpecCatalog.CodeSupplier(code, supplierId));
            if (spec == null || spec.ids().isEmpty()) continue;          // R5: no mold / no CAV spec
            Set<Integer> measured = measuredByLot.getOrDefault(lotId, Set.of());
            List<Integer> missing = spec.ids().stream().filter(id -> !measured.contains(id)).toList();
            if (missing.isEmpty()) continue;                             // this inspection covered all → no row
            List<Integer> measuredIds = spec.ids().stream().filter(measured::contains).toList();

            CavMissingEvent e = new CavMissingEvent();
            e.setIqcLotId(lotId);
            e.setPeriodYm(ym.toString());
            e.setInspectionDate(inspDate);
            e.setDrawingCode(code);
            e.setLotNo(lotNo);
            e.setPartName(spec.partName());
            e.setSupplierName(spec.supplierName());
            e.setSupplierCode(codeBySupplierId.get(supplierId));
            e.setTotalCav(spec.ids().size());
            e.setDefinedCavs(CavCsv.encode(spec.ids()));
            e.setMeasuredCavs(CavCsv.encode(measuredIds));
            e.setMissingCavs(CavCsv.encode(missing));
            e.setMissingCount(missing.size());
            e.setMeasuredCount(measuredIds.size());
            e.setCavRange(CavSpecCatalog.cavRange(spec.ids()));
            e.setFrozen(frozen);
            e.setEtlRunId(etlRunId);
            e.setComputedAt(now);
            out.add(e);
        }
        return out;
    }
}

package com.smtv.dashboard.mold.query;

import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import com.smtv.dashboard.mold.api.dto.MoldSummaryDto;
import com.smtv.dashboard.mold.entity.MoldLifespan;
import com.smtv.dashboard.mold.repository.MoldRepository;
import com.smtv.dashboard.mold.repository.MoldStatusCount;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/** Block-7 lifecycle summary: status-bucket counts (UNTRACKED excluded), the ratio-desc molds list,
 *  and the top-N expiring molds. estimateExpireDate is left null (forecast deferred, K7-4). */
@Service
public class MoldSummaryService {

    private static final int TOP_EXPIRING = 5;

    private final MoldRepository repo;
    private final SupplierRepository supplierRepo;

    public MoldSummaryService(MoldRepository repo, SupplierRepository supplierRepo) {
        this.repo = repo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public MoldSummaryDto lifecycle() {
        Map<String, Long> counts = repo.countByStatus().stream()
            .collect(Collectors.toMap(MoldStatusCount::getStatus, MoldStatusCount::getCnt));
        int ok = counts.getOrDefault("OK", 0L).intValue();
        int warn = counts.getOrDefault("WARN", 0L).intValue();
        int expired = counts.getOrDefault("EXPIRED", 0L).intValue();
        // UNTRACKED is intentionally NOT surfaced in any bucket (honest-data decision).

        List<MoldLifespan> ratioMolds = repo.withRatioDesc();
        // Resolve supplier_id -> code so each tile entry can be labelled by NCC code (name kept as fallback).
        Set<Long> supplierIds = ratioMolds.stream()
            .map(MoldLifespan::getSupplierId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> codeBySupplierId = supplierIds.isEmpty() ? Map.of()
            : supplierRepo.findAllById(supplierIds).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getCode, (a, b) -> a));
        List<MoldSummaryDto.MoldEntry> molds = ratioMolds.stream()
            .map(m -> toEntry(m, m.getSupplierId() != null ? codeBySupplierId.get(m.getSupplierId()) : null))
            .toList();

        List<MoldSummaryDto.TopExpiring> top = repo.topByRatio(PageRequest.of(0, TOP_EXPIRING)).stream()
            // estimateExpireDate = null: no consumption-rate formula spec'd yet (forecast deferred, K7-4).
            .map(m -> new MoldSummaryDto.TopExpiring(m.getDrawingCode(), m.getUsageRatio(), null))
            .toList();

        return new MoldSummaryDto(ok, warn, expired, molds, top);
    }

    /** componentCode is null — this per-source table holds raw drawing codes only, no master join
     *  (mirrors the claim/oqc raw-codes decision). moldCode = drawing code; shots labels actually carry
     *  PCS values (K = SHOTS × CAV), per the customer's O/K-in-PCS formula of record. */
    private static MoldSummaryDto.MoldEntry toEntry(MoldLifespan m, String supplierCode) {
        return new MoldSummaryDto.MoldEntry(
            m.getDrawingCode(), m.getSupplierName(), supplierCode, null, m.getPcsCap(), m.getReceivedPcs(),
            m.getUsageRatio(), m.getStatus());
    }
}

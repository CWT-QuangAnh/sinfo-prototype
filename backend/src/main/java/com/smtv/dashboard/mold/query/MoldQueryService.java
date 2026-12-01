package com.smtv.dashboard.mold.query;

import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import com.smtv.dashboard.mold.api.dto.MoldRowDto;
import com.smtv.dashboard.mold.entity.MoldLifespan;
import com.smtv.dashboard.mold.repository.MoldRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class MoldQueryService {

    private final MoldRepository repo;
    private final SupplierRepository supplierRepo;

    public MoldQueryService(MoldRepository repo, SupplierRepository supplierRepo) {
        this.repo = repo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public Page<MoldRowDto> list(String status, String ncc, String q, Pageable pageable) {
        Page<MoldLifespan> page = repo.search(blankToNull(status), blankToNull(ncc), blankToNull(q), pageable);

        // Resolve supplier_id -> code so each row can be labelled by NCC code (name kept as fallback).
        Set<Long> supplierIds = page.getContent().stream()
            .map(MoldLifespan::getSupplierId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> codeBySupplierId = supplierIds.isEmpty() ? Map.of()
            : supplierRepo.findAllById(supplierIds).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getCode, (a, b) -> a));

        return page.map(m -> toRow(m,
            m.getSupplierId() != null ? codeBySupplierId.get(m.getSupplierId()) : null));
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private static MoldRowDto toRow(MoldLifespan m, String supplierCode) {
        return new MoldRowDto(
            m.getId(), m.getStt(), m.getDrawingCode(), m.getPartName(), m.getSupplierName(), supplierCode,
            m.getModel(), m.getCavCount(), m.getRandCavText(), m.getReceivedPcs(), m.getPcsCap(),
            m.getUsageRatio(), m.getStatus(), m.getStatusText(), m.getAssetNo(), m.getPartType());
    }
}

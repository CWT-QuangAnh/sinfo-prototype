package com.smtv.dashboard.btcl.query;

import com.smtv.dashboard.btcl.api.dto.BtclIncidentRowDto;
import com.smtv.dashboard.btcl.entity.BtclIncident;
import com.smtv.dashboard.btcl.repository.BtclIncidentRepository;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class BtclQueryService {
    private final BtclIncidentRepository repo;
    private final SupplierRepository supplierRepo;

    public BtclQueryService(BtclIncidentRepository repo, SupplierRepository supplierRepo) {
        this.repo = repo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public List<BtclIncidentRowDto> list(String type, String supplier, String category, String search) {
        String like = (search == null || search.isBlank())
            ? null : "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
        List<BtclIncident> rows = repo.search(blankToNull(type), blankToNull(supplier),
            blankToNull(category), like);
        // Resolve the supplier FK → master code in one batch (no N+1) so the client can filter by the
        // stable code rather than the verbatim sheet name.
        Set<Long> supplierIds = rows.stream()
            .map(BtclIncident::getSupplierId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> codeById = supplierIds.isEmpty() ? Map.of()
            : supplierRepo.findAllById(supplierIds).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getCode, (a, b) -> a));
        return rows.stream().map(b -> toRow(b, codeById)).toList();
    }

    private static String blankToNull(String s) { return (s == null || s.isBlank()) ? null : s; }

    private static BtclIncidentRowDto toRow(BtclIncident b, Map<Long, String> codeById) {
        String supplierCode = b.getSupplierId() == null ? null : codeById.get(b.getSupplierId());
        return new BtclIncidentRowDto(b.getId(), b.getType(), b.getOccurredOn(), b.getPartCode(),
            b.getPartName(), b.getDefectName(), b.getSupplierName(), supplierCode, b.getDefectCategory(),
            b.getRateText(), b.getEvaluation(), b.getOrigin(), b.getLotNoRaw(), b.getOccurrenceCount());
    }
}

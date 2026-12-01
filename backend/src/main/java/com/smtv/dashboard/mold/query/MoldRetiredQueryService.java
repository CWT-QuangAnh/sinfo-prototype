package com.smtv.dashboard.mold.query;

import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import com.smtv.dashboard.mold.api.dto.MoldRowDto;
import com.smtv.dashboard.mold.entity.MoldRetiredLog;
import com.smtv.dashboard.mold.repository.MoldRetiredLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

/** Read-side for the retired archive log. Reuses MoldRowDto (same display columns as the active list).
 *  mold_retired_log carries NO supplier_id (append-only log, unlike mold_lifespans), so the NCC code is
 *  resolved by matching the stored supplier_name against the supplier master by name — the same
 *  mechanism SupplierResolver used to populate supplier_id on the active lifespans. */
@Service
public class MoldRetiredQueryService {

    private final MoldRetiredLogRepository repo;
    private final SupplierRepository supplierRepo;

    public MoldRetiredQueryService(MoldRetiredLogRepository repo, SupplierRepository supplierRepo) {
        this.repo = repo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public Page<MoldRowDto> list(String ncc, String q, Pageable pageable) {
        Page<MoldRetiredLog> page = repo.search(blankToNull(ncc), blankToNull(q), pageable);
        Map<String, String> codeByName = MoldSupplierCode.codeByName(supplierRepo);
        return page.map(m -> toRow(m, MoldSupplierCode.lookup(codeByName, m.getSupplierName())));
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private static MoldRowDto toRow(MoldRetiredLog m, String supplierCode) {
        return new MoldRowDto(
            m.getId(), m.getStt(), m.getDrawingCode(), m.getPartName(), m.getSupplierName(), supplierCode,
            m.getModel(), m.getCavCount(), m.getRandCavText(), m.getReceivedPcs(), m.getPcsCap(),
            m.getUsageRatio(), m.getStatus(), m.getStatusText(), m.getAssetNo(), m.getPartType());
    }
}

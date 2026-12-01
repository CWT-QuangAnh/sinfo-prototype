package com.smtv.dashboard.mold.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import com.smtv.dashboard.mold.api.dto.MoldUsageHistoryDto;
import com.smtv.dashboard.mold.api.dto.MoldUsagePointDto;
import com.smtv.dashboard.mold.entity.MoldRetiredLog;
import com.smtv.dashboard.mold.entity.MoldRetiredUsage;
import com.smtv.dashboard.mold.repository.MoldRetiredLogRepository;
import com.smtv.dashboard.mold.repository.MoldRetiredUsageRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Read-side for one retired mold's usage history (header stats + ordered monthly points). */
@Service
public class MoldRetiredUsageQueryService {

    private final MoldRetiredLogRepository logRepo;
    private final MoldRetiredUsageRepository usageRepo;
    private final SupplierRepository supplierRepo;

    public MoldRetiredUsageQueryService(MoldRetiredLogRepository logRepo,
                                        MoldRetiredUsageRepository usageRepo,
                                        SupplierRepository supplierRepo) {
        this.logRepo = logRepo;
        this.usageRepo = usageRepo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public MoldUsageHistoryDto history(Long id) {
        MoldRetiredLog m = logRepo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("MoldRetiredLog", id));
        List<MoldUsagePointDto> points = usageRepo
            .findByRetiredLogIdOrderByPeriodYearAscPeriodMonthAsc(id).stream()
            .map(MoldRetiredUsageQueryService::toPoint)
            .toList();
        // mold_retired_log has no supplier_id — resolve the NCC code by name (FE falls back to name).
        String supplierCode = MoldSupplierCode.lookup(
            MoldSupplierCode.codeByName(supplierRepo), m.getSupplierName());
        return new MoldUsageHistoryDto(
            m.getId(), m.getDrawingCode(), m.getPartName(), m.getSupplierName(), supplierCode, m.getModel(),
            m.getAssetNo(), m.getCavCount(), m.getReceivedPcs(), m.getPcsCap(), m.getShotsCap(),
            m.getUsageRatio(), m.getStatus(), m.getStatusText(), points);
    }

    private static MoldUsagePointDto toPoint(MoldRetiredUsage u) {
        return new MoldUsagePointDto(
            u.getPeriodYear(), u.getPeriodMonth(), u.getDeliveredPcs(), u.getCumulativeRatio());
    }
}

package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.oqc.api.dto.OqcRecentMeasurementDto;
import com.smtv.dashboard.oqc.ingest.OqcDimensionKey;
import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcLotItem;
import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import com.smtv.dashboard.oqc.repository.OqcLotItemRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcMeasurementRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;

/**
 * OQC "Đo mới nhất" live feed. Mirrors {@code IqcRecentDimensionService}: pulls a window of recent
 * numeric samples (value_text rows excluded), keeps the first-seen (= newest) per (lot, dimension),
 * and resolves the per-item verdict symbol from {@code oqc_lot_items}. Date-only (decision §2 —
 * OQC measurements carry only {@code inspectionDate}; {@code imported_at} is ETL-tracking, not event
 * time). View-only.
 */
@Service
public class OqcRecentMeasurementService {

    private final OqcMeasurementRepository measRepo;
    private final OqcLotRepository lotRepo;
    private final OqcLotItemRepository lotItemRepo;
    private final DrawingDimensionRepository dimRepo;
    private final OqcMasterCodeResolver codes;

    public OqcRecentMeasurementService(OqcMeasurementRepository measRepo, OqcLotRepository lotRepo,
                                       OqcLotItemRepository lotItemRepo, DrawingDimensionRepository dimRepo,
                                       OqcMasterCodeResolver codes) {
        this.measRepo = measRepo;
        this.lotRepo = lotRepo;
        this.lotItemRepo = lotItemRepo;
        this.dimRepo = dimRepo;
        this.codes = codes;
    }

    @Transactional(readOnly = true)
    public List<OqcRecentMeasurementDto> latest(int limit) {
        int cap = Math.min(Math.max(limit, 1), 100);
        // Pull a window of recent numeric samples, keep the first-seen (= newest) per (lot, dimension).
        List<OqcMeasurement> recent = measRepo.findRecentNumeric(PageRequest.of(0, cap * 20));
        LinkedHashMap<String, OqcMeasurement> firstPerPair = new LinkedHashMap<>();
        for (OqcMeasurement m : recent) {
            // A numeric sample is linked to a drawing dimension only when its sheet item resolved to
            // the master (plan risk: only master-resolved DIM items appear). Unresolved numeric rows
            // have no dimension code/spec to show — skip them rather than NPE on findById(null).
            if (m.getDrawingDimId() == null) continue;
            firstPerPair.putIfAbsent(m.getOqcLotId() + ":" + m.getDrawingDimId(), m);
        }
        return firstPerPair.values().stream().limit(cap).map(this::toDto).toList();
    }

    private OqcRecentMeasurementDto toDto(OqcMeasurement m) {
        OqcLot lot = lotRepo.findById(m.getOqcLotId()).orElse(null);
        DrawingDimension dim = dimRepo.findById(m.getDrawingDimId()).orElse(null);
        // Stored codes are group-qualified (OqcDimensionKey) — show the display label, not the raw key.
        String dimCode = dim == null ? "?" : OqcDimensionKey.label(dim.getDimensionCode());
        // verdictSymbol from the lot's sheet item that resolved to this drawing dimension.
        String symbol = lotItemRepo.findByOqcLotIdOrderBySourceRow(m.getOqcLotId()).stream()
            .filter(it -> m.getDrawingDimId().equals(it.getDrawingDimId()))
            .map(OqcLotItem::getVerdictSymbol).findFirst().orElse(null);
        return new OqcRecentMeasurementDto(
            m.getOqcLotId(),
            lot == null ? null : lot.getComponentId(),
            m.getDrawingDimId(),
            dimCode,
            lot == null ? null : codes.componentCode(lot.getComponentId()),
            lot == null ? null : codes.customerCode(lot.getCustomerId()),
            lot == null ? null : lot.getLotNo(),
            m.getValue(),
            dim == null ? null : dim.getNominal(),
            dim == null ? null : dim.getToleranceMin(),
            dim == null ? null : dim.getToleranceMax(),
            symbol, m.getInspectionDate());
    }
}

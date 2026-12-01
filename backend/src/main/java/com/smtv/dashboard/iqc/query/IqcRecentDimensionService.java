package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.iqc.api.dto.RecentDimensionDto;
import com.smtv.dashboard.iqc.entity.IqcDimensionResult;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.entity.IqcMeasurement;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;

@Service
public class IqcRecentDimensionService {

    private final IqcMeasurementRepository measRepo;
    private final IqcLotRepository lotRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final DrawingDimensionRepository dimRepo;
    private final MasterCodeResolver codes;

    public IqcRecentDimensionService(IqcMeasurementRepository measRepo, IqcLotRepository lotRepo,
                                     IqcDimensionResultRepository dimResultRepo,
                                     DrawingDimensionRepository dimRepo, MasterCodeResolver codes) {
        this.measRepo = measRepo;
        this.lotRepo = lotRepo;
        this.dimResultRepo = dimResultRepo;
        this.dimRepo = dimRepo;
        this.codes = codes;
    }

    @Transactional(readOnly = true)
    public List<RecentDimensionDto> latest(int limit) {
        int cap = Math.min(Math.max(limit, 1), 20);
        // Pull a window of recent numeric samples, keep the first-seen (= newest) per (lot, dimension).
        List<IqcMeasurement> recent = measRepo.findRecentNumeric(PageRequest.of(0, cap * 20));
        LinkedHashMap<String, IqcMeasurement> firstPerPair = new LinkedHashMap<>();
        for (IqcMeasurement m : recent) {
            firstPerPair.putIfAbsent(m.getIqcLotId() + ":" + m.getDrawingDimId(), m);
        }
        return firstPerPair.values().stream().limit(cap).map(this::toDto).toList();
    }

    private RecentDimensionDto toDto(IqcMeasurement m) {
        IqcLot lot = lotRepo.findById(m.getIqcLotId()).orElse(null);
        // The drawing dimension carries the spec (nominal + absolute tolerance bounds) for the range line.
        DrawingDimension dim = dimRepo.findById(m.getDrawingDimId()).orElse(null);
        // The per-lot result carries the verdict symbol and the "Mục" sub-label ("Vị trí") for the cell.
        IqcDimensionResult result = dimResultRepo.findByIqcLotId(m.getIqcLotId()).stream()
            .filter(r -> r.getDrawingDimId().equals(m.getDrawingDimId()))
            .findFirst().orElse(null);
        return new RecentDimensionDto(
            m.getIqcLotId(),
            dim == null ? "?" : dim.getDimensionCode(),
            result == null ? null : result.getDimensionName(),
            dim == null ? null : dim.getUnit(),
            lot == null ? null : codes.componentCode(lot.getComponentId()),
            lot == null ? null : lot.getComponentId(),
            lot == null ? null : codes.supplierCode(lot.getSupplierId()),
            lot == null ? null : lot.getLotNo(),
            m.getValue(),
            dim == null ? null : dim.getNominal(),
            dim == null ? null : dim.getToleranceMin(),
            dim == null ? null : dim.getToleranceMax(),
            result == null ? null : result.getVerdictSymbol(),
            m.getInspectionDate());
    }
}

package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcMeasurementRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Pooled SPC over all in-scope lots for a (component, dimension). Unlike the IQC single-lot
 * {@code IqcSpcService}, OQC pools numeric samples across every lot in the date window (decision §3),
 * because one File-2 sheet = one lot, so a single lot rarely has enough points for a meaningful
 * histogram. Reuses {@link SpcStats} verbatim (population σ; a constant series → Cp/Cpk N/A) — never
 * recompute the math.
 */
@Service
public class OqcSpcService {

    /** Upper bound on lots pulled into a pooled window — generous; one File-2 sheet = one lot/month. */
    private static final int MAX_LOTS = 1000;

    private final OqcLotRepository lotRepo;
    private final OqcMeasurementRepository measRepo;
    private final DrawingDimensionRepository dimRepo;

    public OqcSpcService(OqcLotRepository lotRepo, OqcMeasurementRepository measRepo,
                         DrawingDimensionRepository dimRepo) {
        this.lotRepo = lotRepo;
        this.measRepo = measRepo;
        this.dimRepo = dimRepo;
    }

    /**
     * Pooled SPC for a component+dimension over the [from, to] inspection-date window (either bound
     * may be null for an open range). Gathers all versioned dim ids for the code (like
     * {@code OqcTrendService}) so historical lots referencing older ids still contribute.
     */
    @Transactional(readOnly = true)
    public SpcResult forLotDimensionInScope(Long componentId, Long dimensionId,
                                            LocalDate from, LocalDate to, int bins) {
        DrawingDimension dim = dimRepo.findById(dimensionId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimensionId));

        Set<Long> dimIds = dimRepo.findByComponentIdAndDimensionCode(componentId, dim.getDimensionCode())
            .stream().map(DrawingDimension::getId).collect(Collectors.toSet());
        if (dimIds.isEmpty()) dimIds = Set.of(dimensionId);

        List<OqcLot> lots = lotRepo.search(componentId, null, null, from, to, null,
            PageRequest.of(0, MAX_LOTS)).getContent();

        List<Double> values = new ArrayList<>();
        for (OqcLot lot : lots) {
            for (OqcMeasurement m : measRepo.findByOqcLotId(lot.getId())) {
                if (!dimIds.contains(m.getDrawingDimId())) continue;
                BigDecimal v = m.getValue();
                if (v == null) continue; // skip non-numeric value_text rows
                values.add(v.doubleValue());
            }
        }

        return SpcStats.compute(values,
            dim.getToleranceMin().doubleValue(), dim.getToleranceMax().doubleValue(), bins);
    }
}

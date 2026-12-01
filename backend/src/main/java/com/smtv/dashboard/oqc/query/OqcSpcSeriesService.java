package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.oqc.api.dto.OqcSpcSeriesDto;
import com.smtv.dashboard.oqc.api.dto.OqcSpcSeriesDto.LotPoint;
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
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Per-lot X̄ / Cpk timeline for the SPC charts (decision §3): one {@link LotPoint} per in-scope lot
 * (mean + per-lot Cpk), with the grand mean and ±3·σ control limits computed from the pooled samples.
 * Honest empty-state: if fewer than two lots carry numeric samples, returns an EMPTY lots list — a
 * one-point control chart conveys nothing. Reuses {@link SpcStats} verbatim (population σ; a constant
 * series → Cpk N/A).
 */
@Service
public class OqcSpcSeriesService {

    /** Min lots-with-numeric-samples for a meaningful control chart (decision §3). */
    private static final int MIN_LOTS = 2;
    /** Upper bound on lots pulled into a window. */
    private static final int MAX_LOTS = 1000;

    private final OqcLotRepository lotRepo;
    private final OqcMeasurementRepository measRepo;
    private final DrawingDimensionRepository dimRepo;

    public OqcSpcSeriesService(OqcLotRepository lotRepo, OqcMeasurementRepository measRepo,
                               DrawingDimensionRepository dimRepo) {
        this.lotRepo = lotRepo;
        this.measRepo = measRepo;
        this.dimRepo = dimRepo;
    }

    @Transactional(readOnly = true)
    public OqcSpcSeriesDto forDimensionInScope(Long componentId, Long dimensionId,
                                               LocalDate from, LocalDate to) {
        DrawingDimension dim = dimRepo.findById(dimensionId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimensionId));

        Set<Long> dimIds = dimRepo.findByComponentIdAndDimensionCode(componentId, dim.getDimensionCode())
            .stream().map(DrawingDimension::getId).collect(Collectors.toSet());
        if (dimIds.isEmpty()) dimIds = Set.of(dimensionId);

        double lsl = dim.getToleranceMin().doubleValue();
        double usl = dim.getToleranceMax().doubleValue();

        // search returns inspection_date DESC; reverse to ascending so the timeline reads left→right.
        List<OqcLot> lots = new ArrayList<>(lotRepo.search(componentId, null, null, from, to, null,
            PageRequest.of(0, MAX_LOTS)).getContent());
        Collections.reverse(lots);

        List<LotPoint> points = new ArrayList<>();
        List<Double> pooled = new ArrayList<>();
        for (OqcLot lot : lots) {
            List<Double> lotValues = new ArrayList<>();
            for (OqcMeasurement m : measRepo.findByOqcLotId(lot.getId())) {
                if (!dimIds.contains(m.getDrawingDimId())) continue;
                BigDecimal v = m.getValue();
                if (v == null) continue; // skip value_text rows
                lotValues.add(v.doubleValue());
            }
            if (lotValues.isEmpty()) continue; // lot carries no numeric sample for this dimension
            SpcResult lotStats = SpcStats.compute(lotValues, lsl, usl, 1);
            points.add(new LotPoint(lot.getLotNo(), lot.getInspectionDate(), lotStats.mean(), lotStats.cpk()));
            pooled.addAll(lotValues);
        }

        // Honest empty-state: a single (or zero) lot makes the X̄/Cpk control chart meaningless.
        if (points.size() < MIN_LOTS) {
            return new OqcSpcSeriesDto(List.of(), 0, 0, 0);
        }

        SpcResult overall = SpcStats.compute(pooled, lsl, usl, 1);
        double grandMean = overall.mean();
        double sigma = overall.stdDev();
        return new OqcSpcSeriesDto(points, grandMean, grandMean + 3 * sigma, grandMean - 3 * sigma);
    }
}

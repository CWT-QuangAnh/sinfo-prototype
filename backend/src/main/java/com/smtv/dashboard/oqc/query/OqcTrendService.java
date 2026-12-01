package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto.CavityValue;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto.LotSeries;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto.Point;
import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.stats.ToleranceEvaluator;
import com.smtv.dashboard.oqc.ingest.OqcDimensionKey;
import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import com.smtv.dashboard.oqc.repository.OqcLotItemRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcMeasurementRepository;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;

/** OQC measurement trend. Reuses the IQC MeasurementTrendDto contract (shared OpenAPI MeasurementTrend).
 *  OQC has no cavity → every point carries a single cavityNo=0 reading per seq. */
@Service
public class OqcTrendService {

    private final OqcLotRepository lotRepo;
    private final OqcMeasurementRepository measRepo;
    private final OqcLotItemRepository itemRepo;
    private final DrawingDimensionRepository dimRepo;
    private final OqcMasterCodeResolver codes;

    public OqcTrendService(OqcLotRepository lotRepo, OqcMeasurementRepository measRepo,
                           OqcLotItemRepository itemRepo, DrawingDimensionRepository dimRepo,
                           OqcMasterCodeResolver codes) {
        this.lotRepo = lotRepo;
        this.measRepo = measRepo;
        this.itemRepo = itemRepo;
        this.dimRepo = dimRepo;
        this.codes = codes;
    }

    @Transactional(readOnly = true)
    public MeasurementTrendDto forDimension(Long componentId, Long dimensionId,
                                            LocalDate from, LocalDate to, int lotCount) {
        DrawingDimension dim = dimRepo.findById(dimensionId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimensionId));

        Set<Long> dimIds = dimRepo.findByComponentIdAndDimensionCode(componentId, dim.getDimensionCode())
            .stream().map(DrawingDimension::getId).collect(Collectors.toSet());
        if (dimIds.isEmpty()) dimIds = Set.of(dimensionId);

        // Optional inspection-date window (the FE range picker) bounds which lots feed the run chart.
        int cap = Math.min(Math.max(lotCount, 1), 10);
        List<OqcLot> lots = lotRepo.search(componentId, null, null, from, to, null,
            PageRequest.of(0, cap)).getContent();

        List<LotSeries> series = new ArrayList<>();
        for (OqcLot lot : lots) {
            TreeMap<Integer, TreeMap<Integer, BigDecimal>> bySeq = new TreeMap<>();
            for (OqcMeasurement m : measRepo.findByOqcLotId(lot.getId())) {
                if (!dimIds.contains(m.getDrawingDimId())) continue;
                if (m.getValue() == null) continue; // skip value_text rows
                bySeq.computeIfAbsent(m.getMeasureSeq(), k -> new TreeMap<>())
                     .put(m.getCavityNo(), m.getValue());
            }
            // "Sát NG" (△) is the inspector's per-item verdict in oqc_lot_items (mirrors IQC's
            // per-dimension iqc_dimension_results) — any item for this dimension marked WARN on the lot
            // flags the whole lot's points for the run chart.
            final Set<Long> codeDimIds = dimIds;
            boolean warn = itemRepo.findByOqcLotIdOrderBySourceRow(lot.getId()).stream()
                .anyMatch(it -> codeDimIds.contains(it.getDrawingDimId()) && it.getVerdict() == Judgment.WARN);
            List<Point> points = new ArrayList<>();
            for (var seqEntry : bySeq.entrySet()) {
                List<CavityValue> cavities = new ArrayList<>();
                for (var cavEntry : seqEntry.getValue().entrySet()) {
                    BigDecimal v = cavEntry.getValue();
                    // No per-sample lot number in OQC: an oqc_lot IS one lot, so the series lot_no already
                    // identifies the sample (unlike IQC, where one row aggregates a whole day's lots).
                    cavities.add(new CavityValue(cavEntry.getKey(), v,
                        ToleranceEvaluator.isOk(v, dim.getToleranceMin(), dim.getToleranceMax()), null));
                }
                points.add(new Point(seqEntry.getKey(), cavities));
            }
            series.add(new LotSeries(lot.getLotNo(), lot.getInspectionDate(), warn, points));
        }
        series.removeIf(s -> s.points().isEmpty());

        return new MeasurementTrendDto(
            // group-qualified stored key → display label (see OqcDimensionKey)
            codes.componentCode(componentId), OqcDimensionKey.label(dim.getDimensionCode()),
            dim.getNominal(), dim.getToleranceMin(), dim.getToleranceMax(), dim.getUnit(),
            dim.getCavityCount(), series);
    }
}

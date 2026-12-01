package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto.CavityValue;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto.LotSeries;
import com.smtv.dashboard.iqc.api.dto.MeasurementTrendDto.Point;
import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.entity.IqcMeasurement;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.MeasureSide;
import com.smtv.dashboard.iqc.stats.PairValues;
import com.smtv.dashboard.iqc.stats.ToleranceEvaluator;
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

@Service
public class IqcTrendService {

    private final IqcLotRepository lotRepo;
    private final IqcMeasurementRepository measRepo;
    private final DrawingDimensionRepository dimRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final MasterCodeResolver codes;

    public IqcTrendService(IqcLotRepository lotRepo, IqcMeasurementRepository measRepo,
                           DrawingDimensionRepository dimRepo,
                           IqcDimensionResultRepository dimResultRepo, MasterCodeResolver codes) {
        this.lotRepo = lotRepo;
        this.measRepo = measRepo;
        this.dimRepo = dimRepo;
        this.dimResultRepo = dimResultRepo;
        this.codes = codes;
    }

    /** Upper bound on charted lots — keeps the per-sample run chart bounded over a long history. */
    private static final int MAX_LOTS = 60;

    /** One measurement while it is being grouped by (seq, cavity): the plotted value plus the sample's
     *  own lot number, which differs from the enclosing lot's day-level aggregate. */
    private record Sample(BigDecimal value, String lotNo) {}

    @Transactional(readOnly = true)
    public MeasurementTrendDto forDimension(Long componentId, Long dimensionId, int lotCount) {
        return forDimension(componentId, dimensionId, null, null, lotCount, MeasureSide.MAX);
    }

    /**
     * @param from optional inclusive lower bound on inspection date (null = no lower bound)
     * @param to   optional inclusive upper bound on inspection date (null = no upper bound)
     */
    @Transactional(readOnly = true)
    public MeasurementTrendDto forDimension(Long componentId, Long dimensionId, LocalDate from,
                                            LocalDate to, int lotCount) {
        return forDimension(componentId, dimensionId, from, to, lotCount, MeasureSide.MAX);
    }

    /**
     * @param from optional inclusive lower bound on inspection date (null = no lower bound)
     * @param to   optional inclusive upper bound on inspection date (null = no upper bound)
     * @param side which side of a min/max pair to plot (MAX for backward-compat default)
     */
    @Transactional(readOnly = true)
    public MeasurementTrendDto forDimension(Long componentId, Long dimensionId, LocalDate from,
                                            LocalDate to, int lotCount, MeasureSide side) {
        return forDimension(componentId, dimensionId, from, to, lotCount, side, null);
    }

    /**
     * @param side which side of a min/max pair to plot (MAX for backward-compat default)
     * @param cav  optional cavity filter — when non-null, only samples from that cavity are plotted
     *             (the SPC "CAV" dropdown); null = every cavity (default)
     */
    @Transactional(readOnly = true)
    public MeasurementTrendDto forDimension(Long componentId, Long dimensionId, LocalDate from,
                                            LocalDate to, int lotCount, MeasureSide side, Integer cav) {
        DrawingDimension dim = dimRepo.findById(dimensionId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimensionId));

        // review #4: a dimension code can have multiple versions (different drawing_dim_id); older lots reference
        // an older id. Collect every id sharing this (component, code) so historical lots are included.
        Set<Long> dimIds = dimRepo.findByComponentIdAndDimensionCode(componentId, dim.getDimensionCode())
            .stream().map(DrawingDimension::getId).collect(Collectors.toSet());
        if (dimIds.isEmpty()) dimIds = Set.of(dimensionId);

        int cap = Math.min(Math.max(lotCount, 1), MAX_LOTS);

        List<IqcLot> lots = lotRepo.search(componentId, null, from, to, null, null, null,
            PageRequest.of(0, cap)).getContent();

        List<LotSeries> series = new ArrayList<>();
        for (IqcLot lot : lots) {
            // seq -> cavityNo -> sample (scalar or chosen side of a pair — visual/malformed rows skipped)
            TreeMap<Integer, TreeMap<Integer, Sample>> bySeq = new TreeMap<>();
            for (IqcMeasurement m : measRepo.findByIqcLotId(lot.getId())) {
                if (!dimIds.contains(m.getDrawingDimId())) continue; // review #4: any version of this code
                if (cav != null && m.getCavityNo() != cav) continue; // SPC "CAV" filter: one cavity only
                Double sv = PairValues.sideValue(m, side);
                if (sv == null) continue; // skip visual/malformed value_text rows
                bySeq.computeIfAbsent(m.getMeasureSeq(), k -> new TreeMap<>())
                     .put(m.getCavityNo(), new Sample(BigDecimal.valueOf(sv), m.getLotNo()));
            }
            List<Point> points = new ArrayList<>();
            for (var seqEntry : bySeq.entrySet()) {
                List<CavityValue> cavities = new ArrayList<>();
                for (var cavEntry : seqEntry.getValue().entrySet()) {
                    Sample s = cavEntry.getValue();
                    // review #3: carry cavityNo so the frontend aligns cavities across lots even when missing.
                    // Design note (review #4): all versions' samples are judged against the REQUESTED dim's
                    // tolerance window — the chart shows one current spec line, so isOk is relative to it.
                    cavities.add(new CavityValue(cavEntry.getKey(), s.value(),
                        ToleranceEvaluator.isOk(s.value(), dim.getToleranceMin(), dim.getToleranceMax()),
                        s.lotNo()));
                }
                points.add(new Point(seqEntry.getKey(), cavities));
            }
            // "Sát NG" (△) is the inspector's persisted per-dimension verdict — any version of this
            // dimension code marked WARN on this lot flags the whole lot's points for the run chart.
            final Set<Long> codeDimIds = dimIds;
            boolean warn = dimResultRepo.findByIqcLotId(lot.getId()).stream()
                .anyMatch(r -> codeDimIds.contains(r.getDrawingDimId()) && r.getVerdict() == Judgment.WARN);
            series.add(new LotSeries(lot.getLotNo(), lot.getInspectionDate(), warn, points));
        }
        // Drop lots that carry no numeric sample for this dimension — they would be empty series the
        // frontend must special-case; a clean contract returns only lots with data points.
        series.removeIf(s -> s.points().isEmpty());

        return new MeasurementTrendDto(
            codes.componentCode(componentId), dim.getDimensionCode(),
            dim.getNominal(), dim.getToleranceMin(), dim.getToleranceMax(), dim.getUnit(),
            dim.getCavityCount(), series);
    }
}

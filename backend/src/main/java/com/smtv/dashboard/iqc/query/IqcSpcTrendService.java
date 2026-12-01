package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.api.dto.SpcTrendDto;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.MeasureSide;
import com.smtv.dashboard.iqc.stats.PairValues;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Builds the cross-lot SPC trend (per-lot mean + Cpk over the dimension's whole history) for the
 * X̄-chart and Cpk-over-time chart. Mirrors {@link IqcTrendService}'s lot/version selection but rolls
 * each lot up to a single capability point via {@link SpcStats} instead of returning raw samples.
 */
@Service
public class IqcSpcTrendService {

    /** Upper bound on lots charted — a trend stays readable and the query bounded "từ trước tới nay". */
    private static final int MAX_LOTS = 60;
    /** Per-lot points only read mean/cpk → bins irrelevant; pass the minimum legal value. */
    private static final int UNUSED_BINS = 1;
    /** Bins for the aggregate (overall) histogram across all samples in range. */
    private static final int OVERALL_BINS = 0; // 0 = auto √n bin count (data-range histogram)
    /** Empty aggregate for dimensions with no capability (attribute / no samples). */
    private static final SpcResult EMPTY_OVERALL = new SpcResult(0, 0, 0, 0, 0, null, null, List.of());

    private final IqcLotRepository lotRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final IqcMeasurementRepository measRepo;
    private final DrawingDimensionRepository dimRepo;
    private final MasterCodeResolver codes;

    public IqcSpcTrendService(IqcLotRepository lotRepo, IqcDimensionResultRepository dimResultRepo,
                              IqcMeasurementRepository measRepo,
                              DrawingDimensionRepository dimRepo, MasterCodeResolver codes) {
        this.lotRepo = lotRepo;
        this.dimResultRepo = dimResultRepo;
        this.measRepo = measRepo;
        this.dimRepo = dimRepo;
        this.codes = codes;
    }

    /** Back-compat: defaults to the MAX side (scalar dimensions are side-invariant). */
    @Transactional(readOnly = true)
    public SpcTrendDto forDimension(Long componentId, Long dimensionId, LocalDate from, LocalDate to,
                                    int lotCount) {
        return forDimension(componentId, dimensionId, from, to, lotCount, MeasureSide.MAX);
    }

    @Transactional(readOnly = true)
    public SpcTrendDto forDimension(Long componentId, Long dimensionId, LocalDate from, LocalDate to,
                                    int lotCount, MeasureSide side) {
        return forDimension(componentId, dimensionId, from, to, lotCount, side, null);
    }

    /**
     * @param cav optional cavity filter — when non-null, only that cavity's samples feed the per-lot
     *            Cpk points and the aggregate histogram/KPI (the SPC "CAV" dropdown); null = all cavities.
     */
    @Transactional(readOnly = true)
    public SpcTrendDto forDimension(Long componentId, Long dimensionId, LocalDate from, LocalDate to,
                                    int lotCount, MeasureSide side, Integer cav) {
        DrawingDimension dim = dimRepo.findById(dimensionId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimensionId));

        // Attribute/visual dimensions have no tolerance window → no capability to chart. Return an
        // empty (but well-formed) trend so the UI shows an honest empty-state, never fabricated points.
        if (dim.getToleranceMin() == null || dim.getToleranceMax() == null) {
            return new SpcTrendDto(codes.componentCode(componentId), dim.getDimensionCode(),
                dim.getNominal(), dim.getToleranceMin(), dim.getToleranceMax(), dim.getUnit(),
                false, List.of(), EMPTY_OVERALL);
        }
        // A dimension code can have multiple drawing_dim_id versions; older lots reference older ids.
        // Include every id sharing this (component, code) so the trend spans the full history (review #4).
        Set<Long> versionIds = dimRepo.findByComponentIdAndDimensionCode(componentId, dim.getDimensionCode())
            .stream().map(DrawingDimension::getId).collect(Collectors.toSet());
        final Set<Long> dimIds = versionIds.isEmpty() ? Set.of(dimensionId) : versionIds;

        int cap = Math.min(Math.max(lotCount, 1), MAX_LOTS);
        List<IqcLot> lots = lotRepo.search(componentId, null, from, to, null, null, null,
            PageRequest.of(0, cap)).getContent();

        // Each lot was graded against the tolerance printed on its OWN file (V70), so that is the window
        // its capability must be measured by — master may have moved on since. search() returns
        // newest-first, so the first lot carrying a window is the CURRENT spec: that one anchors the
        // chart's band and the aggregate KPI, and any disagreement among the rest raises specVaries.
        Map<Long, Window> windowByLot = gradedWindows(lots, dimIds);
        Window current = lots.stream().map(l -> windowByLot.get(l.getId()))
            .filter(Objects::nonNull).findFirst()
            .orElseGet(() -> new Window(dim.getToleranceMin(), dim.getToleranceMax()));
        double lsl = current.min().doubleValue();
        double usl = current.max().doubleValue();

        List<SpcTrendDto.Point> points = new ArrayList<>();
        List<Double> allValues = new ArrayList<>();        // every in-range sample → aggregate histogram/KPI
        boolean specVaries = false;
        for (IqcLot lot : lots) {
            List<Double> values = measRepo.findByIqcLotId(lot.getId()).stream()
                .filter(m -> dimIds.contains(m.getDrawingDimId()))
                .filter(m -> cav == null || m.getCavityNo() == cav)   // SPC "CAV" filter: one cavity only
                .map(m -> PairValues.sideValue(m, side))   // scalar OR chosen side of a min/max pair
                .filter(Objects::nonNull)                  // skip visual/malformed value_text rows
                .toList();
            if (values.isEmpty()) continue;               // this lot never measured the dimension → no point
            allValues.addAll(values);
            // Cpk against the window THIS lot was judged by, so a point never claims a capability the
            // lot was never held to. Lots with no window of their own fall back to the current spec.
            Window w = windowByLot.getOrDefault(lot.getId(), current);
            if (!w.equals(current)) specVaries = true;
            SpcResult s = SpcStats.compute(values, w.min().doubleValue(), w.max().doubleValue(), UNUSED_BINS);
            points.add(new SpcTrendDto.Point(lot.getLotNo(), lot.getInspectionDate(), s.n(), s.mean(), s.cpk()));
        }
        SpcResult overall = SpcStats.compute(allValues, lsl, usl, OVERALL_BINS);
        // search() returns newest-first; the chart reads left-to-right oldest → newest. Nulls (no date)
        // sort last so a date-less lot never anchors the time axis.
        points.sort(Comparator.comparing(SpcTrendDto.Point::date,
            Comparator.nullsLast(Comparator.naturalOrder())));

        return new SpcTrendDto(codes.componentCode(componentId), dim.getDimensionCode(),
            dim.getNominal(), current.min(), current.max(), dim.getUnit(),
            specVaries, points, overall);
    }

    /** A tolerance window, compared by value so two lots graded alike collapse to one spec. */
    private record Window(BigDecimal min, BigDecimal max) {
        @Override public boolean equals(Object o) {
            return o instanceof Window w
                && min.compareTo(w.min) == 0 && max.compareTo(w.max) == 0;
        }
        @Override public int hashCode() { return min.stripTrailingZeros().hashCode(); }
    }

    /** The window each lot was actually graded by, for one dimension. Lots with none are absent. */
    private Map<Long, Window> gradedWindows(List<IqcLot> lots, Set<Long> dimIds) {
        if (lots.isEmpty()) return Map.of();
        Set<Long> lotIds = lots.stream().map(IqcLot::getId).collect(Collectors.toSet());
        Map<Long, Window> byLot = new HashMap<>();
        for (var dr : dimResultRepo.findByLotIdsAndDimIds(lotIds, dimIds)) {
            if (dr.getToleranceMin() == null || dr.getToleranceMax() == null) continue;
            byLot.putIfAbsent(dr.getIqcLotId(), new Window(dr.getToleranceMin(), dr.getToleranceMax()));
        }
        return byLot;
    }
}

package com.smtv.dashboard.iqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.entity.IqcMeasurement;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.MeasureSide;
import com.smtv.dashboard.iqc.stats.PairValues;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Per-lot Cpk history for every charted dimension of ONE exported lot, in a fixed number of queries
 * (lots → dimension versions → graded windows → samples) regardless of how many dimensions the phiếu
 * carries. Same capability rule as {@link com.smtv.dashboard.iqc.query.IqcSpcTrendService}: each lot
 * is measured against the tolerance window IT was graded by (V70), falling back to the newest window
 * when a lot carries none, so a point never claims a capability the lot was never held to.
 *
 * <p>Scope is "from the exported lot backwards": lots inspected on or before its inspection date,
 * the most recent {@link #MAX_LOTS}, ordered oldest → newest so the chart reads left to right.
 */
@Service
public class IqcLotCpkHistoryService {

    /** Lots charted per dimension — the exported lot and the 19 before it. */
    private static final int MAX_LOTS = 20;
    /** Per-lot points read only cpk → bins irrelevant; pass the minimum legal value. */
    private static final int UNUSED_BINS = 1;

    private final IqcLotRepository lotRepo;
    private final IqcMeasurementRepository measRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final DrawingDimensionRepository dimRepo;

    public IqcLotCpkHistoryService(IqcLotRepository lotRepo, IqcMeasurementRepository measRepo,
                                   IqcDimensionResultRepository dimResultRepo,
                                   DrawingDimensionRepository dimRepo) {
        this.lotRepo = lotRepo;
        this.measRepo = measRepo;
        this.dimResultRepo = dimResultRepo;
        this.dimRepo = dimRepo;
    }

    /** @return per requested {@code drawingDimId}, its lots' Cpk oldest → newest; dimensions with no
     *          tolerance window (attribute rows) are absent — there is no capability to chart. */
    @Transactional(readOnly = true)
    public Map<Long, List<CpkPoint>> forLot(Long componentId, LocalDate inspectionDate,
                                            Collection<Long> dimensionIds) {
        if (componentId == null || inspectionDate == null || dimensionIds.isEmpty()) return Map.of();
        List<IqcLot> lots = new ArrayList<>(lotRepo.search(componentId, null, null, inspectionDate,
            null, null, null, PageRequest.of(0, MAX_LOTS)).getContent());
        if (lots.isEmpty()) return Map.of();
        Collections.reverse(lots);   // search() is newest-first; the chart reads oldest → newest
        List<Long> lotIds = lots.stream().map(IqcLot::getId).toList();

        // A dimension code can have several drawing_dim_id versions; older lots reference older ids,
        // so every version must fold into the requested id or the history stops at the last re-issue.
        DimIndex dims = index(componentId, dimensionIds);
        Map<Long, Map<Long, List<Double>>> samples = samplesByDimAndLot(lotIds, dims.canonicalByVersion());
        Map<Long, Map<Long, Window>> windows = gradedWindows(lotIds, dims.canonicalByVersion(), lots);

        Map<Long, List<CpkPoint>> out = new LinkedHashMap<>();
        for (Long dimId : dimensionIds) {
            Map<Long, List<Double>> byLot = samples.getOrDefault(dimId, Map.of());
            if (byLot.isEmpty()) continue;
            Map<Long, Window> gradedByLot = windows.getOrDefault(dimId, Map.of());
            Window current = currentWindow(lots, gradedByLot, dims.masterWindows().get(dimId));
            if (current == null) continue;   // attribute dimension — no window, no capability
            List<CpkPoint> points = new ArrayList<>();
            for (IqcLot lot : lots) {
                List<Double> values = byLot.get(lot.getId());
                if (values == null || values.isEmpty()) continue;   // lot never measured this dimension
                Window w = gradedByLot.getOrDefault(lot.getId(), current);
                Double cpk = SpcStats.compute(values, w.min(), w.max(), UNUSED_BINS).cpk();
                // A lot whose samples never vary has no Cpk at all (σ = 0). It is left OUT rather than
                // charted as a hole: on coarse dimensions those lots are common, and the resulting
                // broken line reads as missing data instead of "no capability figure exists".
                if (cpk == null) continue;
                points.add(CpkPoint.of(lot.getInspectionDate(), cpk));
            }
            out.put(dimId, points);
        }
        return out;
    }

    /** {@code canonicalByVersion}: every dimension version of the component that shares a requested
     *  dimension's code, mapped to that requested id (requested ids map to themselves) — without this
     *  the history stops at the last drawing re-issue. {@code masterWindows}: each requested
     *  dimension's master tolerance, the fallback for lots that carry no graded window of their own. */
    private record DimIndex(Map<Long, Long> canonicalByVersion, Map<Long, Window> masterWindows) {}

    private DimIndex index(Long componentId, Collection<Long> dimensionIds) {
        Map<String, Long> canonicalByCode = new HashMap<>();
        Map<Long, Window> masterWindows = new HashMap<>();
        for (DrawingDimension d : dimRepo.findAllById(dimensionIds)) {
            if (d.getDimensionCode() != null) canonicalByCode.putIfAbsent(d.getDimensionCode(), d.getId());
            if (d.getToleranceMin() != null && d.getToleranceMax() != null) {
                masterWindows.put(d.getId(), new Window(d.getToleranceMin(), d.getToleranceMax()));
            }
        }
        Map<Long, Long> canonicalByVersion = new HashMap<>();
        for (Long id : dimensionIds) canonicalByVersion.put(id, id);
        for (DrawingDimension d : dimRepo.findByComponent(componentId, null)) {
            Long canonical = canonicalByCode.get(d.getDimensionCode());
            if (canonical != null) canonicalByVersion.putIfAbsent(d.getId(), canonical);
        }
        return new DimIndex(canonicalByVersion, masterWindows);
    }

    /** One query for every sample of every charted lot, bucketed by (dimension, lot). */
    private Map<Long, Map<Long, List<Double>>> samplesByDimAndLot(List<Long> lotIds,
                                                                  Map<Long, Long> canonicalByVersion) {
        Map<Long, Map<Long, List<Double>>> out = new HashMap<>();
        for (IqcMeasurement m : measRepo.findByIqcLotIdIn(lotIds)) {
            Long dimId = canonicalByVersion.get(m.getDrawingDimId());
            if (dimId == null) continue;                       // not a charted dimension
            Double v = PairValues.sideValue(m, MeasureSide.MAX);
            if (v == null) continue;                           // visual / malformed value_text row
            out.computeIfAbsent(dimId, k -> new HashMap<>())
                .computeIfAbsent(m.getIqcLotId(), k -> new ArrayList<>()).add(v);
        }
        return out;
    }

    /** One query for the window each lot was graded by, bucketed by (dimension, lot). */
    private Map<Long, Map<Long, Window>> gradedWindows(List<Long> lotIds,
                                                       Map<Long, Long> canonicalByVersion,
                                                       List<IqcLot> lots) {
        Map<Long, Map<Long, Window>> out = new HashMap<>();
        if (lots.isEmpty()) return out;
        for (var dr : dimResultRepo.findByLotIdsAndDimIds(lotIds, canonicalByVersion.keySet())) {
            if (dr.getToleranceMin() == null || dr.getToleranceMax() == null) continue;
            Long dimId = canonicalByVersion.get(dr.getDrawingDimId());
            if (dimId == null) continue;
            out.computeIfAbsent(dimId, k -> new HashMap<>())
                .putIfAbsent(dr.getIqcLotId(),
                    new Window(dr.getToleranceMin().doubleValue(), dr.getToleranceMax().doubleValue()));
        }
        return out;
    }

    /** The newest graded window for the dimension (the spec the exported lot itself was held to);
     *  falls back to the master tolerance, and null when the dimension has none at all. */
    private static Window currentWindow(List<IqcLot> lots, Map<Long, Window> gradedByLot, Window master) {
        for (int i = lots.size() - 1; i >= 0; i--) {
            Window w = gradedByLot.get(lots.get(i).getId());
            if (w != null) return w;
        }
        return master;
    }

    private record Window(double min, double max) {
        Window(BigDecimal min, BigDecimal max) { this(min.doubleValue(), max.doubleValue()); }
    }
}

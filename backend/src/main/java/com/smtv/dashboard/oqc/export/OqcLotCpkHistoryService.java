package com.smtv.dashboard.oqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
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
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Per-lot Cpk history for every charted dimension of ONE exported OQC lot, in a fixed number of
 * queries (lots → dimension versions → samples) regardless of how many inspection items the phiếu
 * carries. Mirrors {@link com.smtv.dashboard.iqc.export.IqcLotCpkHistoryService}; OQC grades against
 * the MASTER tolerance (no per-lot graded window), so a dimension with a half-missing window is
 * skipped rather than charted against a limit it was never held to.
 *
 * <p>Scope is "from the exported lot backwards": lots inspected on or before its inspection date,
 * the most recent {@link #MAX_LOTS}, ordered oldest → newest so the chart reads left to right.
 */
@Service
public class OqcLotCpkHistoryService {

    /** Lots charted per dimension — the exported lot and the 19 before it. */
    private static final int MAX_LOTS = 20;
    /** Per-lot points read only cpk → bins irrelevant; pass the minimum legal value. */
    private static final int UNUSED_BINS = 1;

    private final OqcLotRepository lotRepo;
    private final OqcMeasurementRepository measRepo;
    private final DrawingDimensionRepository dimRepo;

    public OqcLotCpkHistoryService(OqcLotRepository lotRepo, OqcMeasurementRepository measRepo,
                                   DrawingDimensionRepository dimRepo) {
        this.lotRepo = lotRepo;
        this.measRepo = measRepo;
        this.dimRepo = dimRepo;
    }

    /** @return per requested {@code drawingDimId}, its lots' Cpk oldest → newest; dimensions with no
     *          two-sided tolerance are absent — there is no capability to chart. */
    @Transactional(readOnly = true)
    public Map<Long, List<CpkPoint>> forLot(Long componentId, LocalDate inspectionDate,
                                            Collection<Long> dimensionIds) {
        if (componentId == null || inspectionDate == null || dimensionIds.isEmpty()) return Map.of();
        List<OqcLot> lots = new ArrayList<>(lotRepo.search(componentId, null, null, null, inspectionDate,
            null, PageRequest.of(0, MAX_LOTS)).getContent());
        if (lots.isEmpty()) return Map.of();
        Collections.reverse(lots);   // search() is newest-first; the chart reads oldest → newest
        List<Long> lotIds = lots.stream().map(OqcLot::getId).toList();

        DimIndex dims = index(componentId, dimensionIds);
        Map<Long, Map<Long, List<Double>>> samples = samplesByDimAndLot(lotIds, dims.canonicalByVersion());

        Map<Long, List<CpkPoint>> out = new LinkedHashMap<>();
        for (Long dimId : dimensionIds) {
            Window window = dims.windows().get(dimId);
            if (window == null) continue;                        // one-sided / attribute → no capability
            Map<Long, List<Double>> byLot = samples.getOrDefault(dimId, Map.of());
            if (byLot.isEmpty()) continue;
            List<CpkPoint> points = new ArrayList<>();
            for (OqcLot lot : lots) {
                List<Double> values = byLot.get(lot.getId());
                if (values == null || values.isEmpty()) continue;  // lot never measured this dimension
                Double cpk = SpcStats.compute(values, window.min(), window.max(), UNUSED_BINS).cpk();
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

    /** {@code canonicalByVersion}: every dimension version of the component sharing a requested
     *  dimension's code, mapped to that requested id — without this the history stops at the last
     *  drawing re-issue. {@code windows}: the master tolerance each requested dimension is graded by. */
    private record DimIndex(Map<Long, Long> canonicalByVersion, Map<Long, Window> windows) {}

    private DimIndex index(Long componentId, Collection<Long> dimensionIds) {
        Map<String, Long> canonicalByCode = new HashMap<>();
        Map<Long, Window> windows = new HashMap<>();
        for (DrawingDimension d : dimRepo.findAllById(dimensionIds)) {
            if (d.getDimensionCode() != null) canonicalByCode.putIfAbsent(d.getDimensionCode(), d.getId());
            if (d.getToleranceMin() != null && d.getToleranceMax() != null) {
                windows.put(d.getId(), new Window(d.getToleranceMin(), d.getToleranceMax()));
            }
        }
        Map<Long, Long> canonicalByVersion = new HashMap<>();
        for (Long id : dimensionIds) canonicalByVersion.put(id, id);
        for (DrawingDimension d : dimRepo.findByComponent(componentId, null)) {
            Long canonical = canonicalByCode.get(d.getDimensionCode());
            if (canonical != null) canonicalByVersion.putIfAbsent(d.getId(), canonical);
        }
        return new DimIndex(canonicalByVersion, windows);
    }

    /** One query for every sample of every charted lot, bucketed by (dimension, lot). */
    private Map<Long, Map<Long, List<Double>>> samplesByDimAndLot(List<Long> lotIds,
                                                                  Map<Long, Long> canonicalByVersion) {
        Map<Long, Map<Long, List<Double>>> out = new HashMap<>();
        for (OqcMeasurement m : measRepo.findByOqcLotIdIn(lotIds)) {
            Long dimId = canonicalByVersion.get(m.getDrawingDimId());
            if (dimId == null) continue;                       // not a charted dimension
            BigDecimal v = m.getValue();
            if (v == null) continue;                           // value_text (glyph) row
            out.computeIfAbsent(dimId, k -> new HashMap<>())
                .computeIfAbsent(m.getOqcLotId(), k -> new ArrayList<>()).add(v.doubleValue());
        }
        return out;
    }

    private record Window(double min, double max) {
        Window(BigDecimal min, BigDecimal max) { this(min.doubleValue(), max.doubleValue()); }
    }
}

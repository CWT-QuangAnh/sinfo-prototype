package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.api.dto.IqcSpcDimensionDto;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.MeasureSide;
import com.smtv.dashboard.iqc.stats.PairValues;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class IqcSpcService {

    private final IqcMeasurementRepository measRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final DrawingDimensionRepository dimRepo;

    public IqcSpcService(IqcMeasurementRepository measRepo, IqcDimensionResultRepository dimResultRepo,
                         DrawingDimensionRepository dimRepo) {
        this.measRepo = measRepo;
        this.dimResultRepo = dimResultRepo;
        this.dimRepo = dimRepo;
    }

    /** Back-compat: defaults to the MAX side (scalar dimensions are side-invariant). */
    @Transactional(readOnly = true)
    public SpcResult forLotDimension(Long lotId, Long dimensionId, int bins) {
        return forLotDimension(lotId, dimensionId, bins, MeasureSide.MAX);
    }

    @Transactional(readOnly = true)
    public SpcResult forLotDimension(Long lotId, Long dimensionId, int bins, MeasureSide side) {
        DrawingDimension dim = dimRepo.findById(dimensionId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimensionId));
        // This endpoint is scoped to ONE lot, so capability must be measured against the window that lot
        // was actually graded by — the tolerance on its own file (V70). Master is the fallback for lots
        // ingested before V70, and is no longer authoritative: a later workbook may have superseded it.
        var graded = dimResultRepo.findByIqcLotId(lotId).stream()
            .filter(d -> d.getDrawingDimId().equals(dimensionId))
            .filter(d -> d.getToleranceMin() != null && d.getToleranceMax() != null)
            .findFirst();
        BigDecimal lsl = graded.map(d -> d.getToleranceMin()).orElse(dim.getToleranceMin());
        BigDecimal usl = graded.map(d -> d.getToleranceMax()).orElse(dim.getToleranceMax());
        // Attribute/visual dimensions ("Ngoại quan") carry no numeric tolerance window — no capability to
        // compute. Return an empty result instead of NPE-ing on the null bounds (the UI shows empty SPC).
        if (lsl == null || usl == null) {
            return new SpcResult(0, 0, 0, 0, 0, null, null, List.of());
        }
        List<Double> values = measRepo.findByIqcLotId(lotId).stream()
            .filter(m -> m.getDrawingDimId().equals(dimensionId))
            .map(m -> PairValues.sideValue(m, side))   // scalar OR chosen side of a min/max pair
            .filter(java.util.Objects::nonNull)        // skip non-numeric value_text rows
            .toList();
        return SpcStats.compute(values, lsl.doubleValue(), usl.doubleValue(), bins);
    }

    /**
     * Distinct measured cavity numbers for a component, ascending — the SPC "CAV" filter options.
     * CAV-mode only ({@code cavity_no > 0}); LOTNO-mode components return an empty list, which the FE
     * uses to keep the filter disabled at "Tất cả".
     */
    @Transactional(readOnly = true)
    public List<Integer> cavitiesForComponent(Long componentId) {
        return measRepo.distinctCavitiesForComponent(componentId);
    }

    /** Postgres ARE mirror of the FE PAIR_RE (a "min/max" text sample, decimal comma or dot). */
    private static final String PAIR_RE_SQL =
        "^\\s*[-+]?\\d+(?:[.,]\\d+)?\\s*/\\s*[-+]?\\d+(?:[.,]\\d+)?\\s*$";

    /**
     * All selectable SPC dimensions for a component, aggregated across ALL its lots (the dropdown must
     * list every position related to the mã linh kiện — not just the newest lot's). Dedups versioned
     * drawing_dim_ids by {@code dimensionCode}, keeping the latest version as the representative id, and
     * mirrors the FE selectability rule: a dimension is offered when it has scalar samples, or min/max
     * pairs together with a spec window (attribute/visual-only positions are excluded).
     */
    @Transactional(readOnly = true)
    public List<IqcSpcDimensionDto> dimensionsForComponent(Long componentId) {
        Map<String, Agg> byCode = new LinkedHashMap<>();
        for (Object[] r : measRepo.measuredDimensionsForComponent(componentId, PAIR_RE_SQL)) {
            String code = (String) r[1];
            byCode.computeIfAbsent(code, k -> new Agg()).merge(
                ((Number) r[0]).longValue(),   // drawing_dim_id
                (BigDecimal) r[2],             // nominal
                (BigDecimal) r[3],             // tolerance_min
                (BigDecimal) r[4],             // tolerance_max
                (String) r[5],                 // unit
                (String) r[8],                 // dimension_name
                Boolean.TRUE.equals(r[6]),     // has_numeric
                Boolean.TRUE.equals(r[7]));    // has_pair
        }

        List<IqcSpcDimensionDto> out = new ArrayList<>();
        for (Map.Entry<String, Agg> e : byCode.entrySet()) {
            Agg a = e.getValue();
            boolean hasTolerance = a.tolMin != null && a.tolMax != null;
            boolean pair = a.hasPair && hasTolerance;      // FE isPairBlock needs a spec window
            boolean selectable = a.hasNumeric || pair;     // FE selectableBlocks
            if (!selectable) continue;
            out.add(new IqcSpcDimensionDto(
                a.dimId, e.getKey(), a.name, a.nominal, a.tolMin, a.tolMax, a.unit, pair));
        }
        out.sort(Comparator
            .comparingLong((IqcSpcDimensionDto d) -> numericCode(d.dimensionCode()))
            .thenComparing(IqcSpcDimensionDto::dimensionCode));
        return out;
    }

    /** Leading-integer of a dimension code for numeric sort ("42" → 42); non-numeric sorts last. */
    private static long numericCode(String code) {
        if (code == null) return Long.MAX_VALUE;
        int i = 0;
        while (i < code.length() && Character.isDigit(code.charAt(i))) i++;
        return i == 0 ? Long.MAX_VALUE : Long.parseLong(code.substring(0, i));
    }

    /** Per-dimension_code accumulator: keeps the latest-version (highest id) row, ORs the flags. */
    private static final class Agg {
        long dimId = Long.MIN_VALUE;
        BigDecimal nominal, tolMin, tolMax;
        String unit, name;
        boolean hasNumeric, hasPair;

        void merge(long id, BigDecimal nom, BigDecimal tMin, BigDecimal tMax,
                   String u, String nm, boolean numeric, boolean pair) {
            hasNumeric |= numeric;
            hasPair |= pair;
            if (id > dimId) {   // latest version is the representative for spec + name
                dimId = id; nominal = nom; tolMin = tMin; tolMax = tMax; unit = u; name = nm;
            }
        }
    }
}

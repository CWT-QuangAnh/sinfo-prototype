package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.iqc.api.dto.IqcLotCardDto;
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

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Wall IQC lot-card feed: the N most-recently-measured (component, position) pairs in a given month,
 * each enriched with the numeric series that backs the sparkline + histogram + tolerance band. The card
 * is keyed by the item+position, not the lot, so several lots of the same position within the month
 * collapse to ONE card — the newest of them. That card shows that lot ALONE: the header (supplier,
 * ngày KT, status) already names a single inspection, and the chart must plot the same one, or the line
 * belongs to no lot on screen. The month-wide distribution lives on the SPC detail, which can label it.
 */
@Service
public class IqcLotCardService {

    private final IqcMeasurementRepository measRepo;
    private final IqcLotRepository lotRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final DrawingDimensionRepository dimRepo;
    private final MasterCodeResolver codes;

    public IqcLotCardService(IqcMeasurementRepository measRepo, IqcLotRepository lotRepo,
                             IqcDimensionResultRepository dimResultRepo,
                             DrawingDimensionRepository dimRepo, MasterCodeResolver codes) {
        this.measRepo = measRepo;
        this.lotRepo = lotRepo;
        this.dimResultRepo = dimResultRepo;
        this.dimRepo = dimRepo;
        this.codes = codes;
    }

    /** Back-compat: blank month → the latest month that has measured data. */
    @Transactional(readOnly = true)
    public List<IqcLotCardDto> recent(int limit) {
        return recent(limit, null);
    }

    @Transactional(readOnly = true)
    public List<IqcLotCardDto> recent(int limit, String month) {
        int cap = Math.min(Math.max(limit, 1), 10);
        YearMonth ym = resolveMonth(month);
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();

        // Seeds: recent numeric samples IN THE MONTH (newest first). De-dup to one seed per
        // (componentId, dimensionCode) — the card is keyed by item+position, not lot, so several lots
        // of the same position in the month collapse to one card (its series is aggregated below).
        List<IqcMeasurement> recent = measRepo.findRecentNumericBetween(from, to, PageRequest.of(0, cap * 40));
        Map<Long, Long> lotComponent = new HashMap<>();   // lotId  -> componentId (resolve once)
        Map<Long, String> dimCode = new HashMap<>();       // dimId  -> dimensionCode (resolve once)
        LinkedHashMap<String, IqcMeasurement> firstPerPair = new LinkedHashMap<>();
        for (IqcMeasurement m : recent) {
            Long comp = lotComponent.computeIfAbsent(m.getIqcLotId(),
                id -> lotRepo.findById(id).map(IqcLot::getComponentId).orElse(null));
            String code = dimCode.computeIfAbsent(m.getDrawingDimId(),
                id -> dimRepo.findById(id).map(DrawingDimension::getDimensionCode).orElse(null));
            if (comp == null || code == null) continue;
            firstPerPair.putIfAbsent(comp + ":" + code, m);
        }
        return firstPerPair.values().stream().limit(cap).map(this::toCard).toList();
    }

    /** Blank/absent month → the latest month with measured data, else the current calendar month. */
    private YearMonth resolveMonth(String month) {
        if (month != null && !month.isBlank()) {
            return YearMonth.parse(month);
        }
        List<String> months = measRepo.distinctMeasurementMonths();
        return months.isEmpty() ? YearMonth.now() : YearMonth.parse(months.get(0));
    }

    private IqcLotCardDto toCard(IqcMeasurement seed) {
        Long seedLotId = seed.getIqcLotId();
        IqcLot seedLot = lotRepo.findById(seedLotId).orElse(null);
        Long componentId = seedLot == null ? null : seedLot.getComponentId();
        Long dimId = seed.getDrawingDimId();
        DrawingDimension dim = dimRepo.findById(dimId).orElse(null);
        String code = dim == null ? null : dim.getDimensionCode();

        // The CURRENT LOT's series: that lot's numeric samples on this position, ordered oldest→newest
        // (cavity, then seq) so the run-chart reads left-to-right in measurement order and the histogram
        // bins one inspection. Spec + name come from the very drawing_dim row those samples reference —
        // a dimension code can have several versions, and reading the spec off a different one (say the
        // highest id) would band the chart with a window the measurements were never judged against.
        List<BigDecimal> values = measRepo.findByIqcLotId(seedLotId).stream()
            .filter(m -> dimId.equals(m.getDrawingDimId()) && m.getValue() != null)
            .sorted(Comparator.comparingInt(IqcMeasurement::getCavityNo)
                    .thenComparingInt(IqcMeasurement::getMeasureSeq))
            .map(IqcMeasurement::getValue)
            .toList();

        // Header (supplier, ngày KT, status) = the seed's lot = the newest lot that measured this
        // position (seeds arrive newest-first), the same lot the series above comes from.
        IqcDimensionResult res = dimResultRepo.findByIqcLotId(seedLotId).stream()
            .filter(r -> dimId.equals(r.getDrawingDimId())).findFirst().orElse(null);

        return new IqcLotCardDto(
            componentId == null ? null : codes.componentCode(componentId),
            seedLot == null ? null : seedLot.getPartName(),
            seedLot == null ? null : codes.supplierCode(seedLot.getSupplierId()),
            seedLot == null ? null : seedLot.getInspectionDate(),
            code,
            res == null ? null : res.getDimensionName(),
            dim == null ? null : dim.getNominal(),
            dim == null ? null : dim.getToleranceMin(),
            dim == null ? null : dim.getToleranceMax(),
            dim == null ? null : dim.getUnit(),
            values,
            statusOf(res),
            componentId,
            seedLotId);
    }

    /** Lower the ingest verdict to the wall's ok/warn/ng status dot. Absent verdict → "ok" (no alarm). */
    private String statusOf(IqcDimensionResult res) {
        if (res == null || res.getVerdict() == null) {
            return "ok";
        }
        return switch (res.getVerdict()) {
            case NG -> "ng";
            case WARN -> "warn";
            case OK -> "ok";
        };
    }
}

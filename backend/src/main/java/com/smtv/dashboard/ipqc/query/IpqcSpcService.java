package com.smtv.dashboard.ipqc.query;

import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.ipqc.entity.IpqcMeasurement;
import com.smtv.dashboard.ipqc.repository.IpqcInspectionItemRepository;
import com.smtv.dashboard.ipqc.repository.IpqcLotRepository;
import com.smtv.dashboard.ipqc.repository.IpqcMeasurementRepository;
import com.smtv.dashboard.ipqc.repository.IpqcSpcRepository;
import com.smtv.dashboard.ipqc.repository.IpqcSpcRepository.PooledMeasurementRow;
import com.smtv.dashboard.iqc.stats.SpcResult;
import com.smtv.dashboard.iqc.stats.SpcStats;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
public class IpqcSpcService {

    private final IpqcInspectionItemRepository itemRepo;
    private final IpqcMeasurementRepository measRepo;
    private final IpqcLotRepository lotRepo;
    private final IpqcSpcRepository spcRepo;

    public IpqcSpcService(IpqcInspectionItemRepository itemRepo,
                          IpqcMeasurementRepository measRepo,
                          IpqcLotRepository lotRepo,
                          IpqcSpcRepository spcRepo) {
        this.itemRepo = itemRepo;
        this.measRepo = measRepo;
        this.lotRepo = lotRepo;
        this.spcRepo = spcRepo;
    }

    @Transactional(readOnly = true)
    public SpcResult forLotItem(Long lotId, Long itemId, int bins) {
        var it = itemRepo.findById(itemId)
            .filter(i -> i.getLotId().equals(lotId))
            .orElseThrow(() -> new ResourceNotFoundException("IpqcInspectionItem", itemId));
        if (!"dim".equals(it.getItemType()))
            throw new IllegalArgumentException("SPC only valid for dim items");
        // A dim may carry a two-sided spec ("a~b"), a one-sided lower bound ("Trên X" → LSL only), or no
        // spec at all (JAM items with no parseable limit). computeWithLimits handles all three: it renders
        // one-sided capability when exactly one limit is present and an empty result when neither is.
        Double lsl = it.getLsl() == null ? null : it.getLsl().doubleValue();
        Double usl = it.getUsl() == null ? null : it.getUsl().doubleValue();
        if (lsl == null && usl == null) {
            return new SpcResult(0, 0, 0, 0, 0, null, null, java.util.List.of());
        }
        List<Double> values = measRepo.findByItemIdOrderByReadingIndex(itemId).stream()
            .map(IpqcMeasurement::getValue)
            .filter(Objects::nonNull)
            .map(BigDecimal::doubleValue)
            .toList();
        return SpcStats.computeWithLimits(values, lsl, usl, bins);
    }

    /**
     * SPC for a dim item, optionally pooled across other lots holding the SAME dimension
     * (machine + sku + model + name + spec) within [from, to]. Null range ⇒ single-lot,
     * identical to {@link #forLotItem}, with a one-point trend for the anchor lot.
     */
    @Transactional(readOnly = true)
    public IpqcSpcResponse spcWithTrend(Long lotId, Long itemId, LocalDate from, LocalDate to, int bins) {
        // A half-open range (exactly one of from/to null) would flow into a native `BETWEEN :from
        // AND :to` where the null bound matches zero rows — silently indistinguishable from "no
        // data in this range". Reject both that and an inverted range before any query work.
        if ((from == null) != (to == null)) {
            throw new BusinessException("VALIDATION_FAILED", "error.validation.failed",
                "from and to must both be present or both absent");
        }
        if (from != null && from.isAfter(to)) {
            throw new BusinessException("VALIDATION_FAILED", "error.validation.failed",
                "from must not be after to");
        }

        var it = itemRepo.findById(itemId)
            .filter(i -> i.getLotId().equals(lotId))
            .orElseThrow(() -> new ResourceNotFoundException("IpqcInspectionItem", itemId));
        if (!"dim".equals(it.getItemType()))
            throw new IllegalArgumentException("SPC only valid for dim items");
        var lot = lotRepo.findById(lotId)
            .orElseThrow(() -> new ResourceNotFoundException("IpqcLot", lotId));

        Double lsl = it.getLsl() == null ? null : it.getLsl().doubleValue();
        Double usl = it.getUsl() == null ? null : it.getUsl().doubleValue();
        if (lsl == null && usl == null) {
            return new IpqcSpcResponse(new SpcResult(0, 0, 0, 0, 0, null, null, List.of()), List.of());
        }

        // Single-lot (default) — reuse the existing path and emit one trend point.
        if (from == null && to == null) {
            SpcResult single = forLotItem(lotId, itemId, bins);
            List<IpqcSpcTrendPoint> trend = single.n() == 0 ? List.of()
                : List.of(new IpqcSpcTrendPoint(lotId, lot.getInspectionDate(), lot.getShift(),
                                                single.cpk(), single.mean(), single.n()));
            return new IpqcSpcResponse(single, trend);
        }

        // Pooled — one native selection, then group + stats in Java.
        List<PooledMeasurementRow> rows = spcRepo.findPooled(
            lot.getMachine(), lot.getSku(), lot.getModel(), it.getName(),
            it.getNominal(), it.getLsl(), it.getUsl(), from, to);

        Map<Long, List<PooledMeasurementRow>> byLot = new LinkedHashMap<>(); // insertion = date order
        List<Double> all = new ArrayList<>();
        for (PooledMeasurementRow r : rows) {
            byLot.computeIfAbsent(r.getLotId(), k -> new ArrayList<>()).add(r);
            if (r.getValue() != null) all.add(r.getValue().doubleValue());
        }

        List<IpqcSpcTrendPoint> trend = new ArrayList<>(byLot.size());
        for (List<PooledMeasurementRow> group : byLot.values()) {
            List<Double> vals = group.stream()
                .map(PooledMeasurementRow::getValue)
                .filter(Objects::nonNull)
                .map(BigDecimal::doubleValue)
                .toList();
            SpcResult gs = SpcStats.computeWithLimits(vals, lsl, usl, bins);
            PooledMeasurementRow first = group.get(0);
            trend.add(new IpqcSpcTrendPoint(first.getLotId(), first.getDate(), first.getShift(),
                                            gs.cpk(), gs.mean(), gs.n()));
        }

        SpcResult pooled = SpcStats.computeWithLimits(all, lsl, usl, bins);
        return new IpqcSpcResponse(pooled, trend);
    }
}

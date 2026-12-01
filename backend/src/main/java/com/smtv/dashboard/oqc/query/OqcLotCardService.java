package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.oqc.api.dto.OqcLotCardDto;
import com.smtv.dashboard.oqc.ingest.OqcDimensionKey;
import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcLotItem;
import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import com.smtv.dashboard.oqc.repository.OqcLotItemRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcMeasurementRepository;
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
 * Wall OQC lot-card feed: the N most-recently-measured (component, dimension) pairs in a given month,
 * each enriched with the numeric series that backs the sparkline + histogram + tolerance band. Mirrors
 * {@link com.smtv.dashboard.iqc.query.IqcLotCardService}: the card is keyed by the item+dimension, NOT
 * the lot, so several lots of the same dimension within the month collapse to ONE card — the newest of
 * them — and that card shows that lot ALONE, matching the single shipment its header (customer, lot
 * number, status) names. Two OQC differences from IQC: the lot resolves a customer (not a supplier),
 * and the per-dimension verdict + friendly name come from the inspection item (OqcLotItem) filtered by
 * {@code drawingDimId} — OQC has no per-(lot, dimension) result table.
 */
@Service
public class OqcLotCardService {

    private final OqcMeasurementRepository measRepo;
    private final OqcLotRepository lotRepo;
    private final OqcLotItemRepository lotItemRepo;
    private final DrawingDimensionRepository dimRepo;
    private final OqcMasterCodeResolver codes;

    public OqcLotCardService(OqcMeasurementRepository measRepo, OqcLotRepository lotRepo,
                             OqcLotItemRepository lotItemRepo, DrawingDimensionRepository dimRepo,
                             OqcMasterCodeResolver codes) {
        this.measRepo = measRepo;
        this.lotRepo = lotRepo;
        this.lotItemRepo = lotItemRepo;
        this.dimRepo = dimRepo;
        this.codes = codes;
    }

    /** Back-compat: blank month → the latest month that has measured data. */
    @Transactional(readOnly = true)
    public List<OqcLotCardDto> recent(int limit) {
        return recent(limit, null);
    }

    @Transactional(readOnly = true)
    public List<OqcLotCardDto> recent(int limit, String month) {
        int cap = Math.min(Math.max(limit, 1), 10);
        YearMonth ym = resolveMonth(month);
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();

        // Seeds: recent numeric samples IN THE MONTH (newest first). De-dup to one seed per
        // (componentId, dimensionCode) — the card is keyed by item+dimension, not lot, so several lots
        // of the same dimension in the month collapse to one card (its series is aggregated below).
        List<OqcMeasurement> recent = measRepo.findRecentNumericBetween(from, to, PageRequest.of(0, cap * 40));
        Map<Long, Long> lotComponent = new HashMap<>();   // lotId -> componentId (resolve once)
        Map<Long, String> dimCode = new HashMap<>();       // dimId -> dimensionCode (resolve once)
        LinkedHashMap<String, OqcMeasurement> firstPerPair = new LinkedHashMap<>();
        for (OqcMeasurement m : recent) {
            Long comp = lotComponent.computeIfAbsent(m.getOqcLotId(),
                id -> lotRepo.findById(id).map(OqcLot::getComponentId).orElse(null));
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

    private OqcLotCardDto toCard(OqcMeasurement seed) {
        Long seedLotId = seed.getOqcLotId();
        OqcLot seedLot = lotRepo.findById(seedLotId).orElse(null);
        Long componentId = seedLot == null ? null : seedLot.getComponentId();
        Long dimId = seed.getDrawingDimId();
        DrawingDimension dim = dimRepo.findById(dimId).orElse(null);
        String code = dim == null ? null : dim.getDimensionCode();

        // The CURRENT LOT's series: that lot's numeric samples on this dimension, ordered oldest→newest
        // (cavity, then seq) so the run-chart reads left-to-right in measurement order and the histogram
        // bins one shipment. Spec + name come from the very drawing_dim row those samples reference — a
        // dimension code can have several versions, and reading the spec off a different one (say the
        // highest id) would band the chart with a window the measurements were never judged against.
        List<BigDecimal> values = measRepo.findByOqcLotId(seedLotId).stream()
            .filter(m -> dimId.equals(m.getDrawingDimId()) && m.getValue() != null)
            .sorted(Comparator.comparingInt(OqcMeasurement::getCavityNo)
                    .thenComparingInt(OqcMeasurement::getMeasureSeq))
            .map(OqcMeasurement::getValue)
            .toList();

        // Header (customer, lot number, verdict/name) = the seed's lot = the newest lot that measured
        // this dimension (seeds arrive newest-first), the same lot the series above comes from. OQC
        // keeps the verdict + friendly name on the inspection item; pick the seed lot's item that
        // resolved to this dimension (sheet order, first match).
        OqcLotItem item = lotItemRepo.findByOqcLotIdOrderBySourceRow(seedLotId).stream()
            .filter(it -> dimId.equals(it.getDrawingDimId()))
            .findFirst().orElse(null);

        return new OqcLotCardDto(
            // Wall SKU = the customer drawing number WITH its revision letter (components.drawing_no,
            // e.g. "D23A13097013B"), matching the OQC list/detail "Mã linh kiện" — not the K4 part code.
            componentId == null ? null : codes.customerPartNo(componentId),
            seedLot == null ? null : seedLot.getLotNo(),
            seedLot == null ? null : seedLot.getPartName(),
            seedLot == null ? null : codes.customerCode(seedLot.getCustomerId()),
            seedLot == null ? null : seedLot.getCustomerName(),
            // `code` is the group-qualified STORE key (OqcDimensionKey) — the card shows its two parts
            // separately: the group in the row's position slot, the bare name as the dimension label.
            OqcDimensionKey.name(code),
            OqcDimensionKey.group(code),
            item == null ? null : item.getItemName(),
            dim == null ? null : dim.getNominal(),
            dim == null ? null : dim.getToleranceMin(),
            dim == null ? null : dim.getToleranceMax(),
            dim == null ? null : dim.getUnit(),
            values,
            statusOf(item),
            componentId,
            dimId);
    }

    /** Lower the ingest verdict to the wall's ok/warn/ng status dot. Absent verdict → "ok" (no alarm). */
    private String statusOf(OqcLotItem item) {
        if (item == null || item.getVerdict() == null) {
            return "ok";
        }
        return switch (item.getVerdict()) {
            case NG -> "ng";
            case WARN -> "warn";
            case OK -> "ok";
        };
    }
}

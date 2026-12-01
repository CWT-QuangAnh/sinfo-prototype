package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.oqc.api.dto.OqcComponentOptionDto;
import com.smtv.dashboard.oqc.api.dto.OqcDimensionSummaryDto;
import com.smtv.dashboard.oqc.ingest.OqcDimensionKey;
import com.smtv.dashboard.oqc.api.dto.OqcInspectionItemDto;
import com.smtv.dashboard.oqc.api.dto.OqcLotDetailDto;
import com.smtv.dashboard.oqc.api.dto.OqcLotSummaryDto;
import com.smtv.dashboard.oqc.api.dto.OqcProductOptionDto;
import com.smtv.dashboard.oqc.api.dto.OqcSampleDto;
import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcLotItem;
import com.smtv.dashboard.oqc.entity.OqcResultFilter;
import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProduct;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus;
import com.smtv.dashboard.master.oqcproduct.repository.OqcProductRepository;
import com.smtv.dashboard.oqc.repository.OqcArrivalRepository;
import com.smtv.dashboard.oqc.repository.OqcLotItemRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.ToleranceEvaluator;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Read-side assembly for OQC lots. No writes. */
@Service
public class OqcQueryService {

    private final OqcLotRepository lotRepo;
    private final OqcArrivalRepository arrivalRepo;
    private final OqcProductRepository productRepo;
    private final OqcMeasurementRepository measRepo;
    private final OqcLotItemRepository lotItemRepo;
    private final DrawingDimensionRepository drawingDimRepo;
    private final OqcMasterCodeResolver codes;

    public OqcQueryService(OqcLotRepository lotRepo, OqcArrivalRepository arrivalRepo,
                           OqcProductRepository productRepo, OqcMeasurementRepository measRepo,
                           OqcLotItemRepository lotItemRepo,
                           DrawingDimensionRepository drawingDimRepo, OqcMasterCodeResolver codes) {
        this.lotRepo = lotRepo;
        this.arrivalRepo = arrivalRepo;
        this.productRepo = productRepo;
        this.measRepo = measRepo;
        this.lotItemRepo = lotItemRepo;
        this.drawingDimRepo = drawingDimRepo;
        this.codes = codes;
    }

    /** Display fields for a lot's list row / detail header. The top <b>Mã linh kiện</b> is the customer
     *  drawing number WITH its revision letter, taken from the lot's component ({@code components.drawing_no},
     *  e.g. "D23A13097013B"); the registry omits the letter so it is only a fallback. The OQC product
     *  registry (oqc_products) remains the source of truth for <b>Mã phía KH</b>, <b>Model</b> and
     *  <b>Khách hàng</b> — falling back to the component/lot values when the lot is not registered. The lot
     *  maps to its registry row by part_no (K4) ↔ customerPartCode, the same case-/dash-insensitive key the
     *  ingest gate uses. */
    private record DisplayFields(String componentCode, String customerPartNo, String model,
                                 String customerCode, String customerName) {}

    private static String normCode(String v) {
        return v == null ? null : v.trim().toLowerCase().replace("-", "");
    }

    private DisplayFields displayFields(OqcLot lot, OqcProduct op) {
        Long customerId = op != null ? op.getCustomerId() : lot.getCustomerId();
        // Top "Mã linh kiện" = the customer drawing number WITH its revision letter, from the lot's
        // component (components.drawing_no). Registry component_code drops the letter, so use it only as a
        // fallback when the lot has no resolved component. Mã phía KH (sub) / Model / KH stay registry-first.
        String drawingNo = codes.customerPartNo(lot.getComponentId());
        return new DisplayFields(
            drawingNo != null ? drawingNo          : (op != null ? op.getComponentCode() : null),
            op != null ? op.getCustomerPartCode()  : codes.componentCode(lot.getComponentId()),
            op != null ? op.getModel()             : lot.getModelNo(),
            codes.customerCode(customerId),
            op != null ? codes.customerName(customerId) : lot.getCustomerName());
    }

    /** Lot status per File-1 KẾT QUẢ of the matching arrival (same Mã linh kiện + date): {@code "OK"}
     *  or {@code "NG"}, else {@code "PENDING"} when there is no matching arrival or its KẾT QUẢ is blank.
     *  The lot's own measurement-derived status is not surfaced on the read side. */
    private static String deriveStatus(String arrivalKetQua) {
        if ("OK".equals(arrivalKetQua)) return "OK";
        if ("NG".equals(arrivalKetQua)) return "NG";
        return "PENDING";
    }

    /** ACTIVE OQC-product registry rows, for the lots-list "Mã linh kiện" filter dropdown. Sourced from
     *  the registry (the curated whitelist) so every product appears, not only components that already
     *  have ingested lots — the SPC pane keeps its own {@link #listComponentsWithData} selector. Ordered
     *  by componentCode; products with no customerPartCode are dropped (the dropdown filters by it). */
    @Transactional(readOnly = true)
    public List<OqcProductOptionDto> listProductOptions() {
        return productRepo.findByStatus(OqcProductStatus.ACTIVE).stream()
            .filter(p -> p.getCustomerPartCode() != null)
            .sorted(Comparator.comparing(OqcProduct::getComponentCode,
                Comparator.nullsLast(Comparator.naturalOrder())))
            .map(p -> new OqcProductOptionDto(p.getComponentCode(), p.getCustomerPartCode(), p.getModel()))
            .toList();
    }

    @Transactional(readOnly = true)
    public Page<OqcLotSummaryDto> listLots(Long componentId, String partNo, String model, Long customerId,
                                           Long lineId, LocalDate from, LocalDate to, OqcResultFilter result,
                                           Pageable pageable) {
        // The repository compares :result against the enum NAME ('OK'/'NG'/'WARN'); pass the name so
        // the query's string buckets match (mirrors IqcQueryService). null → no "Đánh giá" filter.
        String resultName = result == null ? null : result.name();
        // Registry lookup for display fields (Mã linh kiện / Mã phía KH / Model / KH), keyed by the
        // normalized customerPartCode — built once for the page to avoid an N+1 per lot.
        Map<String, OqcProduct> registry = productRepo.findByStatus(OqcProductStatus.ACTIVE).stream()
            .filter(p -> p.getCustomerPartCode() != null)
            .collect(Collectors.toMap(p -> normCode(p.getCustomerPartCode()), Function.identity(),
                (a, b) -> a, LinkedHashMap::new));
        // Each row is [OqcLot, arrivalKetQua]; the list status derives from the arrival KẾT QUẢ, and the
        // OK/NG buckets are filtered by that same derived status inside the query (see the repo method).
        // Blank model → no filter (mirrors partNo); trim so an empty dropdown value never over-filters.
        String modelFilter = (model == null || model.isBlank()) ? null : model.trim();
        return lotRepo.searchWithArrivalStatus(componentId, partNo, modelFilter, customerId, lineId, from, to, resultName, pageable)
            .map(row -> {
                OqcLot lot = (OqcLot) row[0];
                OqcProduct op = lot.getPartNo() == null ? null : registry.get(normCode(lot.getPartNo()));
                return toSummary(lot, (String) row[1], op);
            });
    }

    /** Numeric/toleranced drawing dimensions of a component, for the SPC selector. Already ordered
     *  by dimensionCode (findByComponent). Defensive toleranceMin/Max != null filter, even though the
     *  column is NOT NULL, so a future nullable-spec change never feeds an undefined SPC window.
     *  The stored code is group-qualified ({@code OqcDimensionKey}); the selector shows its display
     *  label ("Phần cắt D · Vị trí") so two same-named items from different groups are tellable apart. */
    @Transactional(readOnly = true)
    public List<OqcDimensionSummaryDto> listSpcDimensions(Long componentId) {
        return drawingDimRepo.findByComponent(componentId, null).stream()
            .filter(d -> d.getToleranceMin() != null && d.getToleranceMax() != null)
            .map(d -> new OqcDimensionSummaryDto(
                d.getId(), OqcDimensionKey.label(d.getDimensionCode()), d.getNominal(),
                d.getToleranceMin(), d.getToleranceMax(), d.getUnit()))
            .toList();
    }

    /** ACTIVE components that have OQC lots, for the OQC component selectors (ordered by code).
     *  Keeps the OQC dropdowns free of IQC-only components and lets the SPC pane default to a
     *  component that actually has OQC data. */
    @Transactional(readOnly = true)
    public List<OqcComponentOptionDto> listComponentsWithData() {
        return lotRepo.findDistinctComponentOptions();
    }

    @Transactional(readOnly = true)
    public OqcLotDetailDto lotDetail(Long id) {
        OqcLot lot = lotRepo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("OqcLot", id));

        // Display fields (Mã linh kiện / Mã phía KH / Model / KH) come from the oqc_products registry,
        // matched by the lot's part_no (K4) ↔ customerPartCode; fallback to component/lot values if the
        // lot is not registered. Status derives from the matching File-1 arrival (same Mã linh kiện +
        // inspection date) so the detail header agrees with the list column.
        OqcProduct op = lot.getPartNo() == null ? null
            : productRepo.findActiveByCustomerPartCode(lot.getPartNo()).orElse(null);
        DisplayFields disp = displayFields(lot, op);
        String status = deriveStatus(lot.getPartNo() == null ? null
            : arrivalRepo.findKetQua(lot.getPartNo(), lot.getInspectionDate()));

        List<OqcLotItem> items = lotItemRepo.findByOqcLotIdOrderBySourceRow(id);
        Map<Long, List<OqcMeasurement>> byItem = new LinkedHashMap<>();
        for (OqcMeasurement m : measRepo.findByOqcLotId(id)) {
            byItem.computeIfAbsent(m.getOqcLotItemId(), k -> new ArrayList<>()).add(m);
        }

        // tolerance lookup for per-sample numeric coloring (only resolved numeric items)
        Set<Long> dimIds = items.stream().map(OqcLotItem::getDrawingDimId)
            .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, DrawingDimension> dimById = dimIds.isEmpty() ? Map.of()
            : drawingDimRepo.findAllById(dimIds).stream()
                .collect(Collectors.toMap(DrawingDimension::getId, Function.identity()));

        List<OqcInspectionItemDto> blocks = new ArrayList<>();
        for (OqcLotItem it : items) {
            DrawingDimension dim = it.getDrawingDimId() == null ? null : dimById.get(it.getDrawingDimId());
            var min = dim == null ? null : dim.getToleranceMin();
            var max = dim == null ? null : dim.getToleranceMax();

            List<OqcSampleDto> samples = byItem.getOrDefault(it.getId(), List.of()).stream()
                .sorted(Comparator.comparingInt(OqcMeasurement::getCavityNo)
                    .thenComparingInt(OqcMeasurement::getMeasureSeq))
                .map(m -> new OqcSampleDto(
                    m.getCavityNo(), m.getMeasureSeq(), m.getValue(), m.getValueText(),
                    // isOkOrNull → null (N/A) when value is null OR the item has no resolved tolerance,
                    // so an absent spec never fabricates an NG (mirrors IQC G16 / Rule 12).
                    m.getValue() == null ? null : ToleranceEvaluator.isOkOrNull(m.getValue(), min, max),
                    // inspector's per-sample glyph (authoritative; the FE colors by this when present)
                    m.getSampleVerdict()))
                .toList();

            blocks.add(new OqcInspectionItemDto(
                it.getSeq(), it.getGroupName(), it.getItemName(), it.getSpecRaw(), it.getMethod(),
                it.getItemType(),
                it.getVerdict() == null ? null : it.getVerdict().name(),
                it.getVerdictSymbol(), it.getDrawingDimId(), samples));
        }

        return new OqcLotDetailDto(
            lot.getId(), lot.getLotNo(),
            disp.componentCode(),
            null, // lineCode — File 1 not in scope
            disp.customerCode(),
            lot.getProductionDate(), lot.getShipDate(), status,
            lot.getOkCount(), lot.getNgCount(), lot.getWarnCount(),
            lot.getComponentId(), lot.getInspectionDate(), lot.getQuantityTotal(),
            disp.model(), lot.getPartName(), lot.getPartNo(),
            disp.customerPartNo(), disp.customerName(),
            lot.getInspectorName(), lot.getApproverName(), lot.getSourceFilePath(),
            blocks);
    }

    private OqcLotSummaryDto toSummary(OqcLot lot, String arrivalKetQua, OqcProduct op) {
        DisplayFields d = displayFields(lot, op);
        return new OqcLotSummaryDto(
            lot.getId(), lot.getLotNo(),
            d.componentCode(),
            d.customerPartNo(),
            null, // lineCode — File 1 not in scope
            d.customerCode(),
            d.customerName(),
            lot.getProductionDate(), lot.getInspectionDate(), lot.getShipDate(),
            deriveStatus(arrivalKetQua),
            lot.getOkCount(), lot.getNgCount(), lot.getWarnCount(),
            d.model(), lot.getPartNo());
    }
}

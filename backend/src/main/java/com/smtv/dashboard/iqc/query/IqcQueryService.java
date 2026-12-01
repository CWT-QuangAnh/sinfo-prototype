package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.api.dto.CavitySampleDto;
import com.smtv.dashboard.iqc.api.dto.DefectDto;
import com.smtv.dashboard.iqc.api.dto.DimensionBlockDto;
import com.smtv.dashboard.iqc.api.dto.IqcLotDetailDto;
import com.smtv.dashboard.iqc.api.dto.IqcLotSummaryDto;
import com.smtv.dashboard.iqc.entity.IqcDimensionResult;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.entity.IqcLotStatus;
import com.smtv.dashboard.iqc.entity.IqcMeasurement;
import com.smtv.dashboard.iqc.entity.IqcResultFilter;
import com.smtv.dashboard.iqc.repository.IqcArrivalRepository;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcMeasurementRepository;
import com.smtv.dashboard.iqc.stats.ToleranceEvaluator;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
import java.util.function.Function;
import java.util.stream.Collectors;

/** Read-side assembly for IQC lots. No writes. */
@Service
public class IqcQueryService {

    private static final Logger log = LoggerFactory.getLogger(IqcQueryService.class);

    private final IqcLotRepository lotRepo;
    private final IqcArrivalRepository arrivalRepo;
    private final IqcMeasurementRepository measRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final DrawingDimensionRepository drawingDimRepo;
    private final MasterCodeResolver codes;

    public IqcQueryService(IqcLotRepository lotRepo,
                           IqcArrivalRepository arrivalRepo,
                           IqcMeasurementRepository measRepo,
                           IqcDimensionResultRepository dimResultRepo,
                           DrawingDimensionRepository drawingDimRepo,
                           MasterCodeResolver codes) {
        this.lotRepo = lotRepo;
        this.arrivalRepo = arrivalRepo;
        this.measRepo = measRepo;
        this.dimResultRepo = dimResultRepo;
        this.drawingDimRepo = drawingDimRepo;
        this.codes = codes;
    }

    private static List<String> splitLotNos(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        List<String> out = new ArrayList<>();
        for (String p : csv.split(",")) {
            String t = p.trim();
            if (!t.isEmpty()) out.add(t);
        }
        return out;
    }

    @Transactional(readOnly = true)
    public Page<IqcLotSummaryDto> listLots(Long componentId, Long supplierId, LocalDate from,
                                           LocalDate to, IqcLotStatus status, IqcResultFilter result,
                                           String type, Pageable pageable) {
        // The repository compares :result against the enum NAME ('OK'/'NG'/'WARN') — passing the
        // constant name (not the enum) avoids Hibernate's "Could not determine ValueMapping" for a
        // parameter that only ever appears against string literals in JPQL.
        String resultName = result == null ? null : result.name();
        return lotRepo.search(componentId, supplierId, from, to, status, resultName, type, pageable)
            .map(this::toSummary);
    }

    @Transactional(readOnly = true)
    public IqcLotDetailDto lotDetail(Long id) {
        IqcLot lot = lotRepo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("IqcLot", id));

        List<IqcMeasurement> measurements = measRepo.findByIqcLotId(id);
        Map<Long, IqcDimensionResult> verdictByDim = dimResultRepo.findByIqcLotId(id).stream()
            .collect(Collectors.toMap(IqcDimensionResult::getDrawingDimId, d -> d, (a, b) -> a));

        Map<Long, List<IqcMeasurement>> byDim = new LinkedHashMap<>();
        for (IqcMeasurement m : measurements) {
            byDim.computeIfAbsent(m.getDrawingDimId(), k -> new ArrayList<>()).add(m);
        }

        // Batch-load every referenced drawing dimension in one query (avoids N+1 over the block loop).
        Map<Long, DrawingDimension> dimById = drawingDimRepo.findAllById(byDim.keySet()).stream()
            .collect(Collectors.toMap(DrawingDimension::getId, Function.identity()));

        List<DimensionBlockDto> blocks = new ArrayList<>();
        for (Map.Entry<Long, List<IqcMeasurement>> e : byDim.entrySet()) {
            DrawingDimension dim = dimById.get(e.getKey());
            if (dim == null) {
                // Orphaned measurement: drawingDimId has no DrawingDimension row. Surface it, don't hide it.
                log.warn("IqcLot {}: drawingDimId {} has no DrawingDimension row — emitting '?' block", id, e.getKey());
            }
            IqcDimensionResult verdict = verdictByDim.get(e.getKey());
            // The window this lot was actually GRADED by (V70) — read off its own dimension result, not
            // re-derived from the component-level master. The customer edits the tolerance in each
            // workbook, so master can legitimately have moved on since ingest; re-deriving here would
            // make the matrix marks and the derived log mã lỗi disagree with the stored verdict.
            // Master stays the fallback for lots ingested before V70 (window columns still null).
            var min = verdict != null && verdict.getToleranceMin() != null
                ? verdict.getToleranceMin() : (dim == null ? null : dim.getToleranceMin());
            var max = verdict != null && verdict.getToleranceMax() != null
                ? verdict.getToleranceMax() : (dim == null ? null : dim.getToleranceMax());

            List<CavitySampleDto> samples = e.getValue().stream()
                .sorted(Comparator.comparingInt(IqcMeasurement::getCavityNo)
                    .thenComparingInt(IqcMeasurement::getMeasureSeq))
                .map(m -> new CavitySampleDto(
                    m.getCavityNo(), m.getMeasureSeq(), m.getValue(), m.getValueText(),
                    // Indeterminate (null), NOT false, for non-numeric samples OR untoleranced
                    // dimensions — never fabricate an NG from a missing spec (G16, Rule 12).
                    ToleranceEvaluator.isOkOrNull(m.getValue(), min, max),
                    m.getLotNo()))
                .toList();

            blocks.add(new DimensionBlockDto(
                e.getKey(),
                dim == null ? "?" : dim.getDimensionCode(),
                dim == null ? null : dim.getNominal(),
                dim == null ? null : dim.getNominalRaw(),
                min, max,
                dim == null ? null : dim.getUnit(),
                verdict == null ? null : verdict.getDimensionName(),
                verdict == null ? null : verdict.getToleranceRaw(),
                verdict == null ? null : verdict.getVerdict().name(),
                verdict == null ? null : verdict.getVerdictSymbol(),
                verdict == null ? 1 : verdict.getSheetPage(),
                samples));
        }
        // Group the matrix by page: blocks of the same position-set render as one table; new-position
        // continuation sheets are separate pages. Stable sort preserves within-page column order.
        blocks.sort(Comparator.comparingInt(DimensionBlockDto::page));

        // The log is DERIVED from the measured values, not read back from the sheet's hand-typed
        // "Hiện Tượng / Mã lỗi" table (still ingested into iqc_defects for reconciliation): that table
        // is filled by the inspector and routinely disagrees with the readings printed beneath it.
        List<DefectDto> defects = DefectLogBuilder.build(blocks);

        // "Ngày hàng về": bridge to iqc_arrivals by EITHER the three-key match — component code (arrivals
        // carry the code in drawing_code; their component_id is null in real data), supplier, and
        // required_date exactly equal to inspection_date — OR the direct serial link report_no = id_no.
        // No FK links the two sources, so this yields null when neither bridge finds a received line.
        String componentCode = codes.componentCode(lot.getComponentId());
        LocalDate arrivalReceiveDate = null;
        boolean canMatchThreeKey = componentCode != null && lot.getSupplierId() != null
            && lot.getInspectionDate() != null;
        if (canMatchThreeKey || lot.getReportNo() != null) {
            List<LocalDate> received = arrivalRepo.findArrivalReceiveDates(
                componentCode, lot.getSupplierId(), lot.getInspectionDate(), lot.getReportNo());
            if (!received.isEmpty()) arrivalReceiveDate = received.get(0);
        }

        return new IqcLotDetailDto(
            lot.getId(), lot.getComponentId(), lot.getLotNo(), lot.getReportNo(),
            componentCode,
            codes.supplierCode(lot.getSupplierId()),
            codes.supplierName(lot.getSupplierId()),
            lot.getInspectionDate(), lot.getStatus().name(), lot.getFinalVerdict(),
            lot.getInspectionMode(),
            lot.getOkCount(), lot.getNgCount(), lot.getWarnCount(), lot.getVerifiedAt(),
            null, // inspectedByEmpCode — resolved in a later task if employee master is wired
            null, // verifiedByUserName — resolved in Task 18 (verify) round-trip
            lot.getSourceFilePath(), lot.getCreatedAt(),
            lot.getRev(), lot.getPartName(), lot.getLotQuantity(), lot.getSampleQuantity(),
            lot.getAql(), lot.getInspectionLevel(), lot.getInspectionAdjustment(),
            arrivalReceiveDate,
            lot.getDistinction(),
            lot.getRoomTemperature(), lot.getRohs(), lot.getInspectorName(),
            lot.getApproverName(), lot.getConfirmerName(), splitLotNos(lot.getLotNos()),
            blocks, defects, lot.getOverflowSheetCount());
    }

    private IqcLotSummaryDto toSummary(IqcLot lot) {
        return new IqcLotSummaryDto(
            lot.getId(), lot.getLotNo(),
            codes.componentCode(lot.getComponentId()),
            codes.supplierCode(lot.getSupplierId()),
            lot.getInspectionDate(), lot.getStatus().name(),
            lot.getOkCount(), lot.getNgCount(), lot.getWarnCount(), lot.getVerifiedAt(),
            lot.getInspectionMode(), lot.getFinalVerdict(), lot.getInspectorName());
    }
}

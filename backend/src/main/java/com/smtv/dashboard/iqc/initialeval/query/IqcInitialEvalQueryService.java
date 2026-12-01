package com.smtv.dashboard.iqc.initialeval.query;

import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.initialeval.api.dto.EvalCavityDto;
import com.smtv.dashboard.iqc.initialeval.api.dto.EvalItemDto;
import com.smtv.dashboard.iqc.initialeval.api.dto.InitialEvalDetailDto;
import com.smtv.dashboard.iqc.initialeval.api.dto.InitialEvalSummaryDto;
import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEval;
import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEvalCavity;
import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEvalItem;
import com.smtv.dashboard.iqc.initialeval.repository.IqcInitialEvalCavityRepository;
import com.smtv.dashboard.iqc.initialeval.repository.IqcInitialEvalItemRepository;
import com.smtv.dashboard.iqc.initialeval.repository.IqcInitialEvalRepository;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class IqcInitialEvalQueryService {

    private final IqcInitialEvalRepository evalRepo;
    private final IqcInitialEvalItemRepository itemRepo;
    private final IqcInitialEvalCavityRepository cavityRepo;
    private final SupplierRepository supplierRepo;

    public IqcInitialEvalQueryService(IqcInitialEvalRepository evalRepo,
                                      IqcInitialEvalItemRepository itemRepo,
                                      IqcInitialEvalCavityRepository cavityRepo,
                                      SupplierRepository supplierRepo) {
        this.evalRepo = evalRepo;
        this.itemRepo = itemRepo;
        this.cavityRepo = cavityRepo;
        this.supplierRepo = supplierRepo;
    }

    @Transactional(readOnly = true)
    public Page<InitialEvalSummaryDto> list(Long supplierId, String component, Pageable pageable) {
        String c = component == null ? "" : component.trim();
        Page<IqcInitialEval> page = evalRepo.search(supplierId, c, pageable);
        List<Long> supplierIds = page.getContent().stream()
                .map(IqcInitialEval::getSupplierId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, String> codeById = supplierRepo.findAllById(supplierIds).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getCode));
        return page.map(e -> new InitialEvalSummaryDto(
                e.getId(), e.getSupplierName(),
                e.getSupplierId() == null ? null : codeById.get(e.getSupplierId()),
                e.getDrawingNo(),
                e.getPartName(), e.getRev(), e.getInspectionDate(), e.getOverallVerdict()));
    }

    @Transactional(readOnly = true)
    public InitialEvalDetailDto detail(Long id) {
        IqcInitialEval e = evalRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("IqcInitialEval", id));
        List<IqcInitialEvalItem> items = itemRepo.findByEvalIdOrderByOrdinal(id);
        Map<Long, List<IqcInitialEvalCavity>> byItem = cavityRepo
                .findByItemIdInOrderByOrdinal(
                        items.stream().map(IqcInitialEvalItem::getId).toList())
                .stream().collect(Collectors.groupingBy(IqcInitialEvalCavity::getItemId));
        List<EvalItemDto> itemDtos = items.stream().map(it -> new EvalItemDto(
                it.getNo(), it.getSpecNominal(), it.getToleranceRaw(), it.getTool(),
                it.getSpecUpper(), it.getSpecLower(), it.getLimitUpper(), it.getLimitLower(),
                byItem.getOrDefault(it.getId(), List.of()).stream()
                        .map(c -> new EvalCavityDto(
                                c.getCavityLabel(), c.getCavityNo(),
                                c.getSamples() == null ? List.of() : Arrays.stream(c.getSamples()).toList(),
                                c.getVerdictSymbol()))
                        .toList()
        )).toList();
        String supplierCode = e.getSupplierId() == null
                ? null
                : supplierRepo.findById(e.getSupplierId()).map(Supplier::getCode).orElse(null);
        return new InitialEvalDetailDto(
                e.getId(), e.getSupplierName(), supplierCode, e.getDrawingNo(),
                e.getPartName(), e.getRev(), e.getInspectionDate(), e.getOverallVerdict(),
                e.getClassification(), e.getProductionMethod(), e.getMeasureTemp(),
                e.getInspector(), e.getApprover(), itemDtos);
    }
}

package com.smtv.dashboard.iqc.initialeval.ingest;

import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEval;
import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEvalCavity;
import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEvalItem;
import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedEvalCavity;
import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedEvalItem;
import com.smtv.dashboard.iqc.initialeval.ingest.model.ParsedInitialEval;
import com.smtv.dashboard.iqc.initialeval.repository.IqcInitialEvalCavityRepository;
import com.smtv.dashboard.iqc.initialeval.repository.IqcInitialEvalItemRepository;
import com.smtv.dashboard.iqc.initialeval.repository.IqcInitialEvalRepository;
import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.supplier.service.SupplierResolver;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Idempotent upsert for one parsed 新規部品検査成績書 workbook.
 * Key: (supplier_name, drawing_no) — on a hit, children are deleted and re-created so
 * re-ingest replaces rather than duplicates.
 */
@Component
public class IqcInitialEvalUpserter {

    private final IqcInitialEvalRepository evalRepo;
    private final IqcInitialEvalItemRepository itemRepo;
    private final IqcInitialEvalCavityRepository cavityRepo;
    private final SupplierResolver supplierResolver;
    private final ComponentRepository componentRepo;

    public IqcInitialEvalUpserter(IqcInitialEvalRepository evalRepo,
                                  IqcInitialEvalItemRepository itemRepo,
                                  IqcInitialEvalCavityRepository cavityRepo,
                                  SupplierResolver supplierResolver,
                                  ComponentRepository componentRepo) {
        this.evalRepo = evalRepo;
        this.itemRepo = itemRepo;
        this.cavityRepo = cavityRepo;
        this.supplierResolver = supplierResolver;
        this.componentRepo = componentRepo;
    }

    @Transactional
    public Long upsert(ParsedInitialEval p, String sourceFile) {
        IqcInitialEval e = evalRepo
            .findBySupplierNameAndDrawingNo(p.supplierName(), p.drawingNo())
            .orElseGet(IqcInitialEval::new);

        if (e.getId() != null) {
            // Replace children: delete cavities first (FK → item), then items
            List<Long> itemIds = itemRepo.findByEvalIdOrderByOrdinal(e.getId())
                .stream().map(IqcInitialEvalItem::getId).toList();
            if (!itemIds.isEmpty()) cavityRepo.deleteByItemIdIn(itemIds);
            itemRepo.deleteByEvalId(e.getId());
        }

        e.setSupplierName(p.supplierName());
        e.setDrawingNo(p.drawingNo());
        e.setSupplierId(supplierResolver.resolveOrCreate(p.supplierName()));
        // Best-effort component link: component code == drawing_no in this domain
        e.setComponentId(componentRepo.findByCode(p.drawingNo())
            .map(com.smtv.dashboard.master.component.entity.Component::getId)
            .orElse(null));
        e.setPartName(p.partName());
        e.setRev(p.rev());
        e.setInspectionDate(p.inspectionDate());
        e.setOverallVerdict(p.overallVerdict());
        e.setClassification(p.classification());
        e.setProductionMethod(p.productionMethod());
        e.setMeasureTemp(p.measureTemp());
        e.setInspector(p.inspector());
        e.setApprover(p.approver());
        e.setSourceFile(sourceFile);
        e.setIngestedAt(Instant.now());
        evalRepo.save(e);

        int itemOrd = 0;
        for (ParsedEvalItem pi : p.items()) {
            IqcInitialEvalItem item = new IqcInitialEvalItem();
            item.setEvalId(e.getId());
            item.setNo(pi.no());
            item.setSpecNominal(pi.specNominal());
            item.setToleranceRaw(pi.toleranceRaw());
            item.setTool(pi.tool());
            item.setSpecUpper(pi.specUpper());
            item.setSpecLower(pi.specLower());
            item.setLimitUpper(pi.limitUpper());
            item.setLimitLower(pi.limitLower());
            item.setOrdinal(itemOrd++);
            itemRepo.save(item);

            int cavOrd = 0;
            for (ParsedEvalCavity pc : pi.cavities()) {
                IqcInitialEvalCavity c = new IqcInitialEvalCavity();
                c.setItemId(item.getId());
                c.setCavityLabel(pc.cavityLabel());
                c.setCavityNo(pc.cavityNo());
                c.setSamples(pc.samples().toArray(new BigDecimal[0]));
                c.setVerdictSymbol(pc.verdictSymbol());
                c.setOrdinal(cavOrd++);
                cavityRepo.save(c);
            }
        }

        return e.getId();
    }
}

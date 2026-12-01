package com.smtv.dashboard.master.component.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.category.repository.CategoryRepository;
import com.smtv.dashboard.master.component.dto.ComponentDto;
import com.smtv.dashboard.master.component.dto.CreateComponentRequest;
import com.smtv.dashboard.master.component.dto.UpdateComponentRequest;
import com.smtv.dashboard.master.component.entity.Component;
import com.smtv.dashboard.master.component.entity.ComponentStatus;
import com.smtv.dashboard.master.component.mapper.ComponentMapper;
import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Component CRUD business logic — clone of the Customer reference service with FK handling. The
 * three optional FKs are validated for existence before any write (a missing referenced row → 404
 * rather than a DB constraint 500), and the related master codes are resolved for the response DTO.
 */
@Service
public class ComponentService {

    private final ComponentRepository repo;
    private final SupplierRepository supplierRepo;
    private final CategoryRepository categoryRepo;
    private final CustomerRepository customerRepo;
    private final ComponentMapper mapper;
    private final AuditService auditService;

    public ComponentService(ComponentRepository repo,
                            SupplierRepository supplierRepo,
                            CategoryRepository categoryRepo,
                            CustomerRepository customerRepo,
                            ComponentMapper mapper,
                            AuditService auditService) {
        this.repo = repo;
        this.supplierRepo = supplierRepo;
        this.categoryRepo = categoryRepo;
        this.customerRepo = customerRepo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<ComponentDto> list(String statusStr, Long supplierId, Long categoryId,
                                   Long customerId, String q, Pageable pageable) {
        ComponentStatus status = Enums.parse(ComponentStatus.class, statusStr, "status");
        return repo.search(status, supplierId, categoryId, customerId, q, pageable).map(this::toDto);
    }

    /** Components on the IQC whitelist (iqc_component_registry), for the IQC "Mã linh kiện" filter. */
    @Transactional(readOnly = true)
    public java.util.List<ComponentDto> listIqcWhitelisted() {
        return repo.findIqcWhitelisted().stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public ComponentDto getById(Long id) {
        return repo.findById(id).map(this::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("Component", id));
    }

    @Transactional
    public ComponentDto create(CreateComponentRequest req, Long actorId) {
        if (repo.existsByCodeAndStatus(req.code(), ComponentStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        validateFks(req.supplierId(), req.categoryId(), req.customerId());
        Component c = new Component();
        c.setCode(req.code());
        c.setNameVi(req.nameVi());
        c.setNameJa(req.nameJa());
        c.setDrawingNo(req.drawingNo());
        c.setSupplierId(req.supplierId());
        c.setCategoryId(req.categoryId());
        c.setCustomerId(req.customerId());
        c.setStatus(ComponentStatus.ACTIVE);
        c.setCreatedBy(actorId);
        Component saved = repo.save(c);
        auditService.record("COMPONENT_CREATE", actorId, null, null);
        return toDto(saved);
    }

    @Transactional
    public ComponentDto update(Long id, UpdateComponentRequest req, Long actorId) {
        Component c = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Component", id));
        if (!c.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(Component.class, id);
        }
        validateFks(req.supplierId(), req.categoryId(), req.customerId());
        c.setNameVi(req.nameVi());
        c.setNameJa(req.nameJa());
        c.setDrawingNo(req.drawingNo());
        c.setSupplierId(req.supplierId());
        c.setCategoryId(req.categoryId());
        c.setCustomerId(req.customerId());
        c.setStatus(Enums.parse(ComponentStatus.class, req.status(), "status"));
        c.setUpdatedBy(actorId);
        Component saved = repo.saveAndFlush(c);
        auditService.record("COMPONENT_UPDATE", actorId, null, null);
        return toDto(saved);
    }

    @Transactional
    public void softDelete(Long id, Long actorId) {
        Component c = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Component", id));
        c.setStatus(ComponentStatus.INACTIVE);
        c.setUpdatedBy(actorId);
        repo.save(c);
        auditService.record("COMPONENT_DELETE", actorId, null, null);
    }

    /** Reject FK ids that point at a non-existent master row, before any write. */
    private void validateFks(Long supplierId, Long categoryId, Long customerId) {
        if (supplierId != null && !supplierRepo.existsById(supplierId)) {
            throw new ResourceNotFoundException("Supplier", supplierId);
        }
        if (categoryId != null && !categoryRepo.existsById(categoryId)) {
            throw new ResourceNotFoundException("Category", categoryId);
        }
        if (customerId != null && !customerRepo.existsById(customerId)) {
            throw new ResourceNotFoundException("Customer", customerId);
        }
    }

    /** Resolve the related master codes (or null) and map to the response DTO. */
    private ComponentDto toDto(Component c) {
        String supplierCode = c.getSupplierId() == null ? null
            : supplierRepo.findById(c.getSupplierId()).map(s -> s.getCode()).orElse(null);
        String categoryCode = c.getCategoryId() == null ? null
            : categoryRepo.findById(c.getCategoryId()).map(cat -> cat.getCode()).orElse(null);
        String customerCode = c.getCustomerId() == null ? null
            : customerRepo.findById(c.getCustomerId()).map(cu -> cu.getCode()).orElse(null);
        return mapper.toDto(c, supplierCode, categoryCode, customerCode);
    }
}

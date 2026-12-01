package com.smtv.dashboard.master.supplier.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.supplier.dto.CreateSupplierRequest;
import com.smtv.dashboard.master.supplier.dto.SupplierDto;
import com.smtv.dashboard.master.supplier.dto.UpdateSupplierRequest;
import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.entity.SupplierStatus;
import com.smtv.dashboard.master.supplier.mapper.SupplierMapper;
import com.smtv.dashboard.master.supplier.repository.SupplierRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Supplier CRUD business logic — clone of the Customer reference service. */
@Service
public class SupplierService {

    private final SupplierRepository repo;
    private final SupplierMapper mapper;
    private final AuditService auditService;

    public SupplierService(SupplierRepository repo, SupplierMapper mapper, AuditService auditService) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<SupplierDto> list(String statusStr, String q, Pageable pageable) {
        SupplierStatus status = Enums.parse(SupplierStatus.class, statusStr, "status");
        return repo.search(status, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public SupplierDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("Supplier", id));
    }

    @Transactional
    public SupplierDto create(CreateSupplierRequest req, Long actorId) {
        if (repo.existsByCodeAndStatus(req.code(), SupplierStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        Supplier s = new Supplier();
        s.setCode(req.code());
        s.setNameVi(req.nameVi());
        s.setNameJa(req.nameJa());
        s.setContactName(req.contactName());
        s.setContactEmail(req.contactEmail());
        s.setContactPhone(req.contactPhone());
        s.setAddress(req.address());
        s.setStatus(SupplierStatus.ACTIVE);
        s.setCreatedBy(actorId);
        Supplier saved = repo.save(s);
        auditService.record("SUPPLIER_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public SupplierDto update(Long id, UpdateSupplierRequest req, Long actorId) {
        Supplier s = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Supplier", id));
        if (!s.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(Supplier.class, id);
        }
        s.setNameVi(req.nameVi());
        s.setNameJa(req.nameJa());
        s.setContactName(req.contactName());
        s.setContactEmail(req.contactEmail());
        s.setContactPhone(req.contactPhone());
        s.setAddress(req.address());
        s.setStatus(Enums.parse(SupplierStatus.class, req.status(), "status"));
        s.setUpdatedBy(actorId);
        Supplier saved = repo.saveAndFlush(s);
        auditService.record("SUPPLIER_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    /**
     * Hard-delete a supplier — but only when nothing references it. A supplier linked to any QC/master
     * data (components, IQC/OQC/BTCL/mold records, …) cannot be removed → {@link BusinessException}
     * (422). Because the delete is gated on zero references, the physical delete never orphans data,
     * so there is no soft-delete/INACTIVE tombstone: a removed supplier disappears from the list.
     */
    @Transactional
    public void delete(Long id, Long actorId) {
        Supplier s = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Supplier", id));
        if (repo.isReferencedByAnyData(id)) {
            throw new BusinessException("SUPPLIER_IN_USE", "error.supplier.inUse",
                "Supplier " + id + " is referenced by existing data");
        }
        repo.delete(s);
        auditService.record("SUPPLIER_DELETE", actorId, null, null);
    }
}

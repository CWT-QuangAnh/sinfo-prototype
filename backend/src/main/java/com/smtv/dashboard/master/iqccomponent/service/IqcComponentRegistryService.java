package com.smtv.dashboard.master.iqccomponent.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.iqccomponent.dto.CreateIqcComponentRequest;
import com.smtv.dashboard.master.iqccomponent.dto.IqcComponentDto;
import com.smtv.dashboard.master.iqccomponent.dto.UpdateIqcComponentRequest;
import com.smtv.dashboard.master.iqccomponent.entity.IqcComponentRegistryEntry;
import com.smtv.dashboard.master.iqccomponent.entity.IqcComponentStatus;
import com.smtv.dashboard.master.iqccomponent.repository.IqcComponentRegistryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;

/** IQC component registry CRUD — mirrors {@code OqcProductService}: ACTIVE-scoped normalized-code
 *  duplicate guard, explicit optimistic-lock check, audit stamping. Supplier links are replaced
 *  wholesale on update (clear + addAll) so the join table always mirrors the request. */
@Service
public class IqcComponentRegistryService {

    private final IqcComponentRegistryRepository repo;
    private final AuditService auditService;

    public IqcComponentRegistryService(IqcComponentRegistryRepository repo, AuditService auditService) {
        this.repo = repo;
        this.auditService = auditService;
    }

    private static String norm(String v) { return (v == null || v.isBlank()) ? null : v.trim(); }

    private static IqcComponentDto toDto(IqcComponentRegistryEntry e) {
        return new IqcComponentDto(e.getId(), e.getName(), e.getCode(), e.getStatus().name(),
            new ArrayList<>(e.getSupplierIds()), e.getCreatedAt(), e.getUpdatedAt(), e.getVersion());
    }

    @Transactional(readOnly = true)
    public Page<IqcComponentDto> list(String statusStr, String q, Long supplierId, Pageable pageable) {
        IqcComponentStatus status = Enums.parse(IqcComponentStatus.class, statusStr, "status");
        return repo.search(status, q, supplierId, pageable).map(IqcComponentRegistryService::toDto);
    }

    @Transactional(readOnly = true)
    public IqcComponentDto getById(Long id) {
        return repo.findById(id).map(IqcComponentRegistryService::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("IqcComponent", id));
    }

    @Transactional
    public IqcComponentDto create(CreateIqcComponentRequest req, Long actorId) {
        String code = norm(req.code());
        if (code != null && repo.existsActiveByCode(code)) {
            throw new DuplicateException("code", code);
        }
        IqcComponentRegistryEntry e = new IqcComponentRegistryEntry();
        e.setName(norm(req.name()));
        e.setCode(code);
        e.setStatus(IqcComponentStatus.ACTIVE);
        e.setSupplierIds(new LinkedHashSet<>(req.supplierIds()));
        e.setCreatedBy(actorId);
        IqcComponentRegistryEntry saved = repo.save(e);
        auditService.record("IQC_COMPONENT_CREATE", actorId, null, null);
        return toDto(saved);
    }

    @Transactional
    public IqcComponentDto update(Long id, UpdateIqcComponentRequest req, Long actorId) {
        IqcComponentRegistryEntry e = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("IqcComponent", id));
        if (!e.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(IqcComponentRegistryEntry.class, id);
        }
        String code = norm(req.code());
        if (code != null && repo.existsActiveByCodeExcludingId(code, id)) {
            throw new DuplicateException("code", code);
        }
        e.setName(norm(req.name()));
        e.setCode(code);
        e.getSupplierIds().clear();
        e.getSupplierIds().addAll(req.supplierIds());
        e.setStatus(Enums.parse(IqcComponentStatus.class, req.status(), "status"));
        e.setUpdatedBy(actorId);
        IqcComponentRegistryEntry saved = repo.saveAndFlush(e);
        auditService.record("IQC_COMPONENT_UPDATE", actorId, null, null);
        return toDto(saved);
    }

    @Transactional
    public void delete(Long id, Long actorId) {
        IqcComponentRegistryEntry e = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("IqcComponent", id));
        repo.delete(e);
        auditService.record("IQC_COMPONENT_DELETE", actorId, null, null);
    }
}

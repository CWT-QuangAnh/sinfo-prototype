package com.smtv.dashboard.master.oqcproduct.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.oqcproduct.dto.CreateOqcProductRequest;
import com.smtv.dashboard.master.oqcproduct.dto.OqcProductDto;
import com.smtv.dashboard.master.oqcproduct.dto.UpdateOqcProductRequest;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProduct;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus;
import com.smtv.dashboard.master.oqcproduct.mapper.OqcProductMapper;
import com.smtv.dashboard.master.oqcproduct.repository.OqcProductRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * OQC product registry CRUD — mirrors {@code CustomerService} (the reference master service):
 * ACTIVE-scoped duplicate guards on each code, explicit optimistic-lock check on update, and audit
 * stamping. Codes are normalized to null when blank so a blank string never occupies a partial-unique
 * slot; duplicate checks only run for a present code. Delete is a hard delete (no table FKs oqc_products).
 */
@Service
public class OqcProductService {

    private final OqcProductRepository repo;
    private final OqcProductMapper mapper;
    private final AuditService auditService;

    public OqcProductService(OqcProductRepository repo, OqcProductMapper mapper, AuditService auditService) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    private static String norm(String v) {
        return (v == null || v.isBlank()) ? null : v.trim();
    }

    @Transactional(readOnly = true)
    public Page<OqcProductDto> list(String statusStr, String q, Pageable pageable) {
        OqcProductStatus status = Enums.parse(OqcProductStatus.class, statusStr, "status");
        return repo.search(status, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public OqcProductDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("OqcProduct", id));
    }

    @Transactional
    public OqcProductDto create(CreateOqcProductRequest req, Long actorId) {
        String compCode = norm(req.componentCode());
        String custCode = norm(req.customerPartCode());
        if (compCode != null && repo.existsActiveByComponentCode(compCode)) {
            throw new DuplicateException("componentCode", compCode);
        }
        if (custCode != null && repo.existsActiveByCustomerPartCode(custCode)) {
            throw new DuplicateException("customerPartCode", custCode);
        }
        OqcProduct p = new OqcProduct();
        p.setComponentName(norm(req.componentName()));
        p.setComponentCode(compCode);
        p.setCustomerPartCode(custCode);
        p.setModel(norm(req.model()));
        p.setCustomerId(req.customerId());
        p.setStatus(OqcProductStatus.ACTIVE);
        p.setCreatedBy(actorId);
        OqcProduct saved = repo.save(p);
        auditService.record("OQC_PRODUCT_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public OqcProductDto update(Long id, UpdateOqcProductRequest req, Long actorId) {
        OqcProduct p = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("OqcProduct", id));
        if (!p.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(OqcProduct.class, id);
        }
        String compCode = norm(req.componentCode());
        String custCode = norm(req.customerPartCode());
        if (compCode != null && repo.existsActiveByComponentCodeExcludingId(compCode, id)) {
            throw new DuplicateException("componentCode", compCode);
        }
        if (custCode != null && repo.existsActiveByCustomerPartCodeExcludingId(custCode, id)) {
            throw new DuplicateException("customerPartCode", custCode);
        }
        p.setComponentName(norm(req.componentName()));
        p.setComponentCode(compCode);
        p.setCustomerPartCode(custCode);
        p.setModel(norm(req.model()));
        p.setCustomerId(req.customerId());
        p.setStatus(Enums.parse(OqcProductStatus.class, req.status(), "status"));
        p.setUpdatedBy(actorId);
        OqcProduct saved = repo.saveAndFlush(p);
        auditService.record("OQC_PRODUCT_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public void delete(Long id, Long actorId) {
        OqcProduct p = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("OqcProduct", id));
        repo.delete(p);
        auditService.record("OQC_PRODUCT_DELETE", actorId, null, null);
    }
}

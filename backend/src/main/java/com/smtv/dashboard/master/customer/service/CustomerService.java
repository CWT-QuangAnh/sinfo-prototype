package com.smtv.dashboard.master.customer.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.customer.dto.CreateCustomerRequest;
import com.smtv.dashboard.master.customer.dto.CustomerDto;
import com.smtv.dashboard.master.customer.dto.UpdateCustomerRequest;
import com.smtv.dashboard.master.customer.entity.Customer;
import com.smtv.dashboard.master.customer.entity.CustomerStatus;
import com.smtv.dashboard.master.customer.mapper.CustomerMapper;
import com.smtv.dashboard.master.customer.repository.CustomerRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Customer CRUD business logic — the <strong>reference service</strong> the other master modules
 * clone. Responsibilities concentrated here so controllers stay thin:
 * <ul>
 *   <li>duplicate {@code code} guard → {@link DuplicateException} (409) before any write;</li>
 *   <li>not-found → {@link ResourceNotFoundException} (404);</li>
 *   <li>explicit optimistic-lock check on update → {@link ObjectOptimisticLockingFailureException}
 *       (409), so a stale client {@code version} loses the race deterministically rather than
 *       silently overwriting;</li>
 *   <li>soft-delete (status → INACTIVE), never a physical delete;</li>
 *   <li>audit stamping ({@code created_by}/{@code updated_by}) + an append-only audit row per
 *       mutation.</li>
 * </ul>
 */
@Service
public class CustomerService {

    private final CustomerRepository repo;
    private final CustomerMapper mapper;
    private final AuditService auditService;

    public CustomerService(CustomerRepository repo, CustomerMapper mapper, AuditService auditService) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<CustomerDto> list(String statusStr, String q, Pageable pageable) {
        CustomerStatus status = Enums.parse(CustomerStatus.class, statusStr, "status");
        return repo.search(status, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public CustomerDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
    }

    @Transactional
    public CustomerDto create(CreateCustomerRequest req, Long actorId) {
        // Scoped to ACTIVE: a soft-deleted (INACTIVE) code can be re-created (see V5 partial index).
        if (repo.existsByCodeAndStatus(req.code(), CustomerStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        Customer c = new Customer();
        c.setCode(req.code());
        c.setNameVi(req.nameVi());
        c.setNameJa(req.nameJa());
        c.setCountry(req.country());
        c.setStatus(CustomerStatus.ACTIVE);
        c.setCreatedBy(actorId);
        Customer saved = repo.save(c);
        auditService.record("CUSTOMER_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public CustomerDto update(Long id, UpdateCustomerRequest req, Long actorId) {
        Customer c = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
        if (!c.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(Customer.class, id);
        }
        c.setNameVi(req.nameVi());
        c.setNameJa(req.nameJa());
        c.setCountry(req.country());
        c.setStatus(Enums.parse(CustomerStatus.class, req.status(), "status"));
        c.setUpdatedBy(actorId);
        // saveAndFlush forces the @Version bump now, so the response carries the incremented
        // version the client must echo on its next update.
        Customer saved = repo.saveAndFlush(c);
        auditService.record("CUSTOMER_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    /**
     * Hard-delete a customer — but only when nothing references it. A customer linked to any QC/master
     * data (components, OQC lots, customer complaints) cannot be removed → {@link BusinessException}
     * (422). Gated on zero references, so the physical delete never orphans data and leaves no
     * INACTIVE tombstone: a removed customer disappears from the list.
     */
    @Transactional
    public void delete(Long id, Long actorId) {
        Customer c = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
        if (repo.isReferencedByAnyData(id)) {
            throw new BusinessException("CUSTOMER_IN_USE", "error.customer.inUse",
                "Customer " + id + " is referenced by existing data");
        }
        repo.delete(c);
        auditService.record("CUSTOMER_DELETE", actorId, null, null);
    }
}

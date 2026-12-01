package com.smtv.dashboard.master.employee.service;

import com.smtv.dashboard.auth.repository.UserRepository;
import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.employee.dto.CreateEmployeeRequest;
import com.smtv.dashboard.master.employee.dto.EmployeeDto;
import com.smtv.dashboard.master.employee.dto.UpdateEmployeeRequest;
import com.smtv.dashboard.master.employee.entity.Employee;
import com.smtv.dashboard.master.employee.entity.EmployeeStatus;
import com.smtv.dashboard.master.employee.mapper.EmployeeMapper;
import com.smtv.dashboard.master.employee.repository.EmployeeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Employee CRUD business logic — clone of the Customer reference service. */
@Service
public class EmployeeService {

    private final EmployeeRepository repo;
    private final EmployeeMapper mapper;
    private final AuditService auditService;
    private final UserRepository userRepo;

    public EmployeeService(EmployeeRepository repo, EmployeeMapper mapper, AuditService auditService,
                           UserRepository userRepo) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
        this.userRepo = userRepo;
    }

    @Transactional(readOnly = true)
    public Page<EmployeeDto> list(String statusStr, String q, Pageable pageable) {
        EmployeeStatus status = Enums.parse(EmployeeStatus.class, statusStr, "status");
        return repo.search(status, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public EmployeeDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("Employee", id));
    }

    @Transactional
    public EmployeeDto create(CreateEmployeeRequest req, Long actorId) {
        if (repo.existsByCodeAndStatus(req.code(), EmployeeStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        validateUserFk(req.userId());
        Employee e = new Employee();
        e.setCode(req.code());
        e.setFullName(req.fullName());
        e.setPosition(req.position());
        e.setDepartment(req.department());
        e.setUserId(req.userId());
        e.setStatus(EmployeeStatus.ACTIVE);
        e.setCreatedBy(actorId);
        Employee saved = repo.save(e);
        auditService.record("EMPLOYEE_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public EmployeeDto update(Long id, UpdateEmployeeRequest req, Long actorId) {
        Employee e = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Employee", id));
        if (!e.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(Employee.class, id);
        }
        validateUserFk(req.userId());
        e.setFullName(req.fullName());
        e.setPosition(req.position());
        e.setDepartment(req.department());
        e.setUserId(req.userId());
        e.setStatus(Enums.parse(EmployeeStatus.class, req.status(), "status"));
        e.setUpdatedBy(actorId);
        Employee saved = repo.saveAndFlush(e);
        auditService.record("EMPLOYEE_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public void softDelete(Long id, Long actorId) {
        Employee e = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Employee", id));
        e.setStatus(EmployeeStatus.INACTIVE);
        e.setUpdatedBy(actorId);
        repo.save(e);
        auditService.record("EMPLOYEE_DELETE", actorId, null, null);
    }

    /** Reject a {@code userId} that points at a non-existent user, before any write (404, not a DB 500). */
    private void validateUserFk(Long userId) {
        if (userId != null && !userRepo.existsById(userId)) {
            throw new ResourceNotFoundException("User", userId);
        }
    }
}

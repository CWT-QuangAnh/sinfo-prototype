package com.smtv.dashboard.master.category.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.category.dto.CreateCategoryRequest;
import com.smtv.dashboard.master.category.dto.CategoryDto;
import com.smtv.dashboard.master.category.dto.UpdateCategoryRequest;
import com.smtv.dashboard.master.category.entity.Category;
import com.smtv.dashboard.master.category.entity.CategoryStatus;
import com.smtv.dashboard.master.category.mapper.CategoryMapper;
import com.smtv.dashboard.master.category.repository.CategoryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Category CRUD business logic — clone of the Customer reference service. */
@Service
public class CategoryService {

    private final CategoryRepository repo;
    private final CategoryMapper mapper;
    private final AuditService auditService;

    public CategoryService(CategoryRepository repo, CategoryMapper mapper, AuditService auditService) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<CategoryDto> list(String statusStr, String q, Pageable pageable) {
        CategoryStatus status = Enums.parse(CategoryStatus.class, statusStr, "status");
        return repo.search(status, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public CategoryDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("Category", id));
    }

    @Transactional
    public CategoryDto create(CreateCategoryRequest req, Long actorId) {
        if (repo.existsByCodeAndStatus(req.code(), CategoryStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        Category c = new Category();
        c.setCode(req.code());
        c.setNameVi(req.nameVi());
        c.setNameJa(req.nameJa());
        c.setStatus(CategoryStatus.ACTIVE);
        c.setCreatedBy(actorId);
        Category saved = repo.save(c);
        auditService.record("CATEGORY_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public CategoryDto update(Long id, UpdateCategoryRequest req, Long actorId) {
        Category c = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Category", id));
        if (!c.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(Category.class, id);
        }
        c.setNameVi(req.nameVi());
        c.setNameJa(req.nameJa());
        c.setStatus(Enums.parse(CategoryStatus.class, req.status(), "status"));
        c.setUpdatedBy(actorId);
        Category saved = repo.saveAndFlush(c);
        auditService.record("CATEGORY_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public void softDelete(Long id, Long actorId) {
        Category c = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Category", id));
        c.setStatus(CategoryStatus.INACTIVE);
        c.setUpdatedBy(actorId);
        repo.save(c);
        auditService.record("CATEGORY_DELETE", actorId, null, null);
    }
}

package com.smtv.dashboard.master.dimension.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.component.repository.ComponentRepository;
import com.smtv.dashboard.master.dimension.dto.CreateDimensionRequest;
import com.smtv.dashboard.master.dimension.dto.DimensionDto;
import com.smtv.dashboard.master.dimension.dto.UpdateDimensionRequest;
import com.smtv.dashboard.master.dimension.entity.DimensionStatus;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.exception.ToleranceOrderException;
import com.smtv.dashboard.master.dimension.mapper.DimensionMapper;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

/**
 * Drawing-dimension CRUD business logic. Beyond the Customer reference patterns it enforces three
 * extras before any write: the parent component FK must exist (→ 404), the tolerance band must be
 * ordered ({@code min <= nominal <= max}, → 422) ahead of the DB check, and the composite business
 * key {@code (component_id, dimension_code, version)} must be unique (→ 409). Optimistic locking is
 * on {@code rowVersion} (the business {@code version} is an immutable revision label).
 */
@Service
public class DrawingDimensionService {

    private static final String DEFAULT_VERSION = "Rev1";
    private static final String DEFAULT_UNIT = "mm";
    private static final int DEFAULT_CAVITY_COUNT = 1;

    private final DrawingDimensionRepository repo;
    private final ComponentRepository componentRepo;
    private final DimensionMapper mapper;
    private final AuditService auditService;

    public DrawingDimensionService(DrawingDimensionRepository repo,
                                   ComponentRepository componentRepo,
                                   DimensionMapper mapper,
                                   AuditService auditService) {
        this.repo = repo;
        this.componentRepo = componentRepo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<DimensionDto> listByComponent(Long componentId, String version) {
        if (!componentRepo.existsById(componentId)) {
            throw new ResourceNotFoundException("Component", componentId);
        }
        return repo.findByComponent(componentId, version).stream().map(mapper::toDto).toList();
    }

    @Transactional(readOnly = true)
    public DimensionDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", id));
    }

    @Transactional
    public DimensionDto create(Long componentId, CreateDimensionRequest req, Long actorId) {
        if (!componentRepo.existsById(componentId)) {
            throw new ResourceNotFoundException("Component", componentId);
        }
        validateTolerance(req.toleranceMin(), req.nominal(), req.toleranceMax());
        String version = req.version() == null ? DEFAULT_VERSION : req.version();
        if (repo.existsByComponentIdAndDimensionCodeAndVersion(componentId, req.dimensionCode(), version)) {
            throw new DuplicateException("dimensionCode", req.dimensionCode() + "@" + version);
        }
        DrawingDimension d = new DrawingDimension();
        d.setComponentId(componentId);
        d.setDimensionCode(req.dimensionCode());
        d.setDimensionType(req.dimensionType());
        d.setCavityCount(req.cavityCount() == null ? DEFAULT_CAVITY_COUNT : req.cavityCount());
        d.setNominal(req.nominal());
        d.setToleranceMin(req.toleranceMin());
        d.setToleranceMax(req.toleranceMax());
        d.setUnit(req.unit() == null ? DEFAULT_UNIT : req.unit());
        d.setVersion(version);
        d.setEffectiveFrom(req.effectiveFrom());
        d.setEffectiveTo(req.effectiveTo());
        d.setNotes(req.notes());
        d.setStatus(DimensionStatus.ACTIVE);
        d.setCreatedBy(actorId);
        DrawingDimension saved = repo.save(d);
        auditService.record("DIMENSION_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public DimensionDto update(Long id, UpdateDimensionRequest req, Long actorId) {
        DrawingDimension d = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", id));
        if (!d.getRowVersion().equals(req.rowVersion())) {
            throw new ObjectOptimisticLockingFailureException(DrawingDimension.class, id);
        }
        validateTolerance(req.toleranceMin(), req.nominal(), req.toleranceMax());
        // dimensionCode + business version (the composite-key parts) are immutable on update.
        d.setDimensionType(req.dimensionType());
        d.setCavityCount(req.cavityCount() == null ? DEFAULT_CAVITY_COUNT : req.cavityCount());
        d.setNominal(req.nominal());
        d.setToleranceMin(req.toleranceMin());
        d.setToleranceMax(req.toleranceMax());
        d.setUnit(req.unit() == null ? DEFAULT_UNIT : req.unit());
        d.setEffectiveTo(req.effectiveTo());
        d.setNotes(req.notes());
        d.setStatus(Enums.parse(DimensionStatus.class, req.status(), "status"));
        d.setUpdatedBy(actorId);
        DrawingDimension saved = repo.saveAndFlush(d);
        auditService.record("DIMENSION_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public void softDelete(Long id, Long actorId) {
        DrawingDimension d = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", id));
        d.setStatus(DimensionStatus.INACTIVE);
        d.setUpdatedBy(actorId);
        repo.save(d);
        auditService.record("DIMENSION_DELETE", actorId, null, null);
    }

    /** Enforce {@code toleranceMin <= nominal <= toleranceMax} ahead of the DB check constraint. */
    private void validateTolerance(BigDecimal min, BigDecimal nominal, BigDecimal max) {
        if (min.compareTo(nominal) > 0 || nominal.compareTo(max) > 0) {
            throw new ToleranceOrderException();
        }
    }
}

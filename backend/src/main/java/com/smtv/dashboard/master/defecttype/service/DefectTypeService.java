package com.smtv.dashboard.master.defecttype.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.defecttype.dto.CreateDefectTypeRequest;
import com.smtv.dashboard.master.defecttype.dto.DefectTypeDto;
import com.smtv.dashboard.master.defecttype.dto.UpdateDefectTypeRequest;
import com.smtv.dashboard.master.defecttype.entity.CauseGroup;
import com.smtv.dashboard.master.defecttype.entity.DefectType;
import com.smtv.dashboard.master.defecttype.entity.DefectTypeStatus;
import com.smtv.dashboard.master.defecttype.mapper.DefectTypeMapper;
import com.smtv.dashboard.master.defecttype.repository.DefectTypeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** DefectType CRUD business logic — clone of the Customer reference service, with an additional
 * {@code causeGroup} filter on list. */
@Service
public class DefectTypeService {

    private final DefectTypeRepository repo;
    private final DefectTypeMapper mapper;
    private final AuditService auditService;

    public DefectTypeService(DefectTypeRepository repo, DefectTypeMapper mapper, AuditService auditService) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<DefectTypeDto> list(String statusStr, String causeGroupStr, String q, Pageable pageable) {
        DefectTypeStatus status = Enums.parse(DefectTypeStatus.class, statusStr, "status");
        CauseGroup causeGroup = Enums.parse(CauseGroup.class, causeGroupStr, "causeGroup");
        return repo.search(status, causeGroup, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public DefectTypeDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("DefectType", id));
    }

    @Transactional
    public DefectTypeDto create(CreateDefectTypeRequest req, Long actorId) {
        if (repo.existsByCodeAndStatus(req.code(), DefectTypeStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        DefectType d = new DefectType();
        d.setCode(req.code());
        d.setNameVi(req.nameVi());
        d.setNameJa(req.nameJa());
        d.setCauseGroup(Enums.parse(CauseGroup.class, req.causeGroup(), "causeGroup"));
        d.setStatus(DefectTypeStatus.ACTIVE);
        d.setCreatedBy(actorId);
        DefectType saved = repo.save(d);
        auditService.record("DEFECT_TYPE_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public DefectTypeDto update(Long id, UpdateDefectTypeRequest req, Long actorId) {
        DefectType d = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("DefectType", id));
        if (!d.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(DefectType.class, id);
        }
        d.setNameVi(req.nameVi());
        d.setNameJa(req.nameJa());
        d.setCauseGroup(Enums.parse(CauseGroup.class, req.causeGroup(), "causeGroup"));
        d.setStatus(Enums.parse(DefectTypeStatus.class, req.status(), "status"));
        d.setUpdatedBy(actorId);
        DefectType saved = repo.saveAndFlush(d);
        auditService.record("DEFECT_TYPE_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public void softDelete(Long id, Long actorId) {
        DefectType d = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("DefectType", id));
        d.setStatus(DefectTypeStatus.INACTIVE);
        d.setUpdatedBy(actorId);
        repo.save(d);
        auditService.record("DEFECT_TYPE_DELETE", actorId, null, null);
    }
}

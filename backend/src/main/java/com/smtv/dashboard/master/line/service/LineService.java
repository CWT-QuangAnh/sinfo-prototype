package com.smtv.dashboard.master.line.service;

import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.master.line.dto.CreateLineRequest;
import com.smtv.dashboard.master.line.dto.LineDto;
import com.smtv.dashboard.master.line.dto.UpdateLineRequest;
import com.smtv.dashboard.master.line.entity.Line;
import com.smtv.dashboard.master.line.entity.LineStatus;
import com.smtv.dashboard.master.line.mapper.LineMapper;
import com.smtv.dashboard.master.line.repository.LineRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Line CRUD business logic — clone of the Customer reference service. */
@Service
public class LineService {

    private final LineRepository repo;
    private final LineMapper mapper;
    private final AuditService auditService;

    public LineService(LineRepository repo, LineMapper mapper, AuditService auditService) {
        this.repo = repo;
        this.mapper = mapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public Page<LineDto> list(String statusStr, String q, Pageable pageable) {
        LineStatus status = Enums.parse(LineStatus.class, statusStr, "status");
        return repo.search(status, q, pageable).map(mapper::toDto);
    }

    @Transactional(readOnly = true)
    public LineDto getById(Long id) {
        return repo.findById(id).map(mapper::toDto)
            .orElseThrow(() -> new ResourceNotFoundException("Line", id));
    }

    @Transactional
    public LineDto create(CreateLineRequest req, Long actorId) {
        if (repo.existsByCodeAndStatus(req.code(), LineStatus.ACTIVE)) {
            throw new DuplicateException("code", req.code());
        }
        Line l = new Line();
        l.setCode(req.code());
        l.setNameVi(req.nameVi());
        l.setNameJa(req.nameJa());
        l.setStatus(LineStatus.ACTIVE);
        l.setCreatedBy(actorId);
        Line saved = repo.save(l);
        auditService.record("LINE_CREATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public LineDto update(Long id, UpdateLineRequest req, Long actorId) {
        Line l = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Line", id));
        if (!l.getVersion().equals(req.version())) {
            throw new ObjectOptimisticLockingFailureException(Line.class, id);
        }
        l.setNameVi(req.nameVi());
        l.setNameJa(req.nameJa());
        l.setStatus(Enums.parse(LineStatus.class, req.status(), "status"));
        l.setUpdatedBy(actorId);
        Line saved = repo.saveAndFlush(l);
        auditService.record("LINE_UPDATE", actorId, null, null);
        return mapper.toDto(saved);
    }

    @Transactional
    public void softDelete(Long id, Long actorId) {
        Line l = repo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Line", id));
        l.setStatus(LineStatus.INACTIVE);
        l.setUpdatedBy(actorId);
        repo.save(l);
        auditService.record("LINE_DELETE", actorId, null, null);
    }
}

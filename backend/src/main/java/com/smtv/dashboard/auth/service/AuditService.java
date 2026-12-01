package com.smtv.dashboard.auth.service;

import com.smtv.dashboard.auth.entity.AuditLog;
import com.smtv.dashboard.auth.repository.AuditLogRepository;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes append-only audit rows. Kept separate from {@link AuthService} so the login/auth flow
 * stays focused and the audit write is a single, reusable responsibility.
 */
@Service
public class AuditService {

    private final AuditLogRepository repo;

    public AuditService(AuditLogRepository repo) {
        this.repo = repo;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String action, Long userId, String ip, String userAgent) {
        AuditLog log = new AuditLog();
        log.setAction(action);
        log.setUserId(userId);
        log.setIpAddress(ip);
        log.setUserAgent(userAgent);
        log.setTraceId(MDC.get("traceId"));
        repo.save(log);
    }

    /** A data-changing action: which entity it touched and what changed ({@code payloadJson}, a JSON document). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String action, Long userId, String entityType, Long entityId, String payloadJson) {
        AuditLog log = new AuditLog();
        log.setAction(action);
        log.setUserId(userId);
        log.setEntityType(entityType);
        log.setEntityId(entityId == null ? null : String.valueOf(entityId));
        log.setPayloadJson(payloadJson);
        log.setTraceId(MDC.get("traceId"));
        repo.save(log);
    }
}

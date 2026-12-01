package com.smtv.dashboard.auth.repository;

import com.smtv.dashboard.auth.entity.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findByUserIdAndAction(Long userId, String action);
    long countByActionAndUserId(String action, Long userId);
}

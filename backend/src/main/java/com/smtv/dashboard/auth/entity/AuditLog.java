package com.smtv.dashboard.auth.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/**
 * Append-only security/audit trail row. Task 10-12 writes login events here so authentication
 * activity is traceable. Data-changing actions (e.g. IQC lot source maintenance) also record which
 * entity they touched ({@code entity_type}/{@code entity_id}) and what changed ({@code payload_json}).
 */
@Entity
@Table(name = "audit_logs")
public class AuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt = Instant.now();

    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false, length = 50)
    private String action;

    @Column(name = "ip_address", length = 45)
    private String ipAddress;

    @Column(name = "user_agent", length = 500)
    private String userAgent;

    @Column(name = "trace_id", length = 36)
    private String traceId;

    @Column(name = "entity_type", length = 50)
    private String entityType;

    @Column(name = "entity_id", length = 100)
    private String entityId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "payload_json", columnDefinition = "jsonb")
    private String payloadJson;

    public Long getId() { return id; }
    public Instant getOccurredAt() { return occurredAt; }
    public Long getUserId() { return userId; }
    public String getAction() { return action; }

    public void setUserId(Long v) { this.userId = v; }
    public void setAction(String v) { this.action = v; }
    public void setIpAddress(String v) { this.ipAddress = v; }
    public void setUserAgent(String v) { this.userAgent = v; }
    public void setTraceId(String v) { this.traceId = v; }
    public void setEntityType(String v) { this.entityType = v; }
    public void setEntityId(String v) { this.entityId = v; }
    public void setPayloadJson(String v) { this.payloadJson = v; }
}

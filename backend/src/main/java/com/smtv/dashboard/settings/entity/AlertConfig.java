package com.smtv.dashboard.settings.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/**
 * Single-row ({@code id = 1}) master switch for NG-detection emails, mapping the V24
 * {@code alert_config} table. Storage only — the email-dispatch side is not yet implemented.
 */
@Entity
@Table(name = "alert_config")
public class AlertConfig {

    @Id
    private Short id = 1;

    @Column(name = "ng_mail_enabled", nullable = false)
    private boolean ngMailEnabled;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    private Integer version = 0;

    public Short getId() { return id; }
    public boolean isNgMailEnabled() { return ngMailEnabled; }
    public void setNgMailEnabled(boolean ngMailEnabled) { this.ngMailEnabled = ngMailEnabled; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(Long updatedBy) { this.updatedBy = updatedBy; }
    public Integer getVersion() { return version; }
}

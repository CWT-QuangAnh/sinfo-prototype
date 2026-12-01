package com.smtv.dashboard.ipqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/**
 * Single-row ({@code id = 1}) store of whether the wall IPQC tile and the {@code /ipqc} list show
 * NG, mapping the V82 {@code ipqc_display_setting} table. Display-only: lot verdicts are never
 * rewritten — when NG is hidden the frontend folds NG into OK.
 */
@Entity
@Table(name = "ipqc_display_setting")
public class IpqcDisplaySetting {

    @Id
    private Short id = 1;

    @Column(name = "show_ng", nullable = false)
    private boolean showNg = true;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    private Integer version = 0;

    public Short getId() { return id; }
    public boolean isShowNg() { return showNg; }
    public void setShowNg(boolean showNg) { this.showNg = showNg; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(Long updatedBy) { this.updatedBy = updatedBy; }
    public Integer getVersion() { return version; }
}

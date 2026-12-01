package com.smtv.dashboard.ph.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Single-row ({@code id = 1}) store of the pH alert bounds edited on the Settings "Ngưỡng PH"
 * screen, mapping the V78 {@code ph_threshold} table. The wall readout derives BOTH the "(5-9PH)"
 * label and the red/cyan alert flag from these numbers, so the two can no longer drift apart.
 */
@Entity
@Table(name = "ph_threshold")
public class PhThreshold {

    @Id
    private Short id = 1;

    @Column(name = "stp_min", nullable = false)
    private BigDecimal stpMin;

    @Column(name = "stp_max", nullable = false)
    private BigDecimal stpMax;

    @Column(name = "wwtp_min", nullable = false)
    private BigDecimal wwtpMin;

    @Column(name = "wwtp_max", nullable = false)
    private BigDecimal wwtpMax;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    private Integer version = 0;

    public Short getId() { return id; }
    public BigDecimal getStpMin() { return stpMin; }
    public void setStpMin(BigDecimal stpMin) { this.stpMin = stpMin; }
    public BigDecimal getStpMax() { return stpMax; }
    public void setStpMax(BigDecimal stpMax) { this.stpMax = stpMax; }
    public BigDecimal getWwtpMin() { return wwtpMin; }
    public void setWwtpMin(BigDecimal wwtpMin) { this.wwtpMin = wwtpMin; }
    public BigDecimal getWwtpMax() { return wwtpMax; }
    public void setWwtpMax(BigDecimal wwtpMax) { this.wwtpMax = wwtpMax; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(Long updatedBy) { this.updatedBy = updatedBy; }
    public Integer getVersion() { return version; }
}

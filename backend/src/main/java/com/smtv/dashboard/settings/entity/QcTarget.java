package com.smtv.dashboard.settings.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Single-row ({@code id = 1}) store of the QC targets edited on the Settings "Mục tiêu" screen,
 * mapping the V24 {@code qc_target} table.
 */
@Entity
@Table(name = "qc_target")
public class QcTarget {

    @Id
    private Short id = 1;

    @Column(name = "claim_target", nullable = false)
    private Integer claimTarget;

    @Column(name = "quality_info_target", nullable = false)
    private Integer qualityInfoTarget;

    @Column(name = "cooperation_target", nullable = false)
    private Integer cooperationTarget;

    @Column(name = "btcl_max_defect_rate", nullable = false)
    private BigDecimal btclMaxDefectRate;

    @Column(name = "iqc_ok_target", nullable = false)
    private BigDecimal iqcOkTarget;

    @Column(name = "oqc_ok_target", nullable = false)
    private BigDecimal oqcOkTarget;

    @Column(name = "ipqc_target", nullable = false)
    private BigDecimal ipqcTarget;

    @Enumerated(EnumType.STRING)
    @Column(name = "claim_target_op", nullable = false, length = 8)
    private ComparisonOperator claimTargetOp;

    @Enumerated(EnumType.STRING)
    @Column(name = "quality_info_target_op", nullable = false, length = 8)
    private ComparisonOperator qualityInfoTargetOp;

    @Enumerated(EnumType.STRING)
    @Column(name = "cooperation_target_op", nullable = false, length = 8)
    private ComparisonOperator cooperationTargetOp;

    @Enumerated(EnumType.STRING)
    @Column(name = "btcl_max_defect_rate_op", nullable = false, length = 8)
    private ComparisonOperator btclMaxDefectRateOp;

    @Enumerated(EnumType.STRING)
    @Column(name = "iqc_ok_target_op", nullable = false, length = 8)
    private ComparisonOperator iqcOkTargetOp;

    @Enumerated(EnumType.STRING)
    @Column(name = "oqc_ok_target_op", nullable = false, length = 8)
    private ComparisonOperator oqcOkTargetOp;

    @Enumerated(EnumType.STRING)
    @Column(name = "ipqc_target_op", nullable = false, length = 8)
    private ComparisonOperator ipqcTargetOp;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    private Integer version = 0;

    public Short getId() { return id; }
    public Integer getClaimTarget() { return claimTarget; }
    public void setClaimTarget(Integer claimTarget) { this.claimTarget = claimTarget; }
    public Integer getQualityInfoTarget() { return qualityInfoTarget; }
    public void setQualityInfoTarget(Integer qualityInfoTarget) { this.qualityInfoTarget = qualityInfoTarget; }
    public Integer getCooperationTarget() { return cooperationTarget; }
    public void setCooperationTarget(Integer cooperationTarget) { this.cooperationTarget = cooperationTarget; }
    public BigDecimal getBtclMaxDefectRate() { return btclMaxDefectRate; }
    public void setBtclMaxDefectRate(BigDecimal btclMaxDefectRate) { this.btclMaxDefectRate = btclMaxDefectRate; }
    public BigDecimal getIqcOkTarget() { return iqcOkTarget; }
    public void setIqcOkTarget(BigDecimal iqcOkTarget) { this.iqcOkTarget = iqcOkTarget; }
    public BigDecimal getOqcOkTarget() { return oqcOkTarget; }
    public void setOqcOkTarget(BigDecimal oqcOkTarget) { this.oqcOkTarget = oqcOkTarget; }
    public BigDecimal getIpqcTarget() { return ipqcTarget; }
    public void setIpqcTarget(BigDecimal ipqcTarget) { this.ipqcTarget = ipqcTarget; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(Long updatedBy) { this.updatedBy = updatedBy; }
    public Integer getVersion() { return version; }

    public ComparisonOperator getClaimTargetOp() { return claimTargetOp; }
    public void setClaimTargetOp(ComparisonOperator v) { this.claimTargetOp = v; }
    public ComparisonOperator getQualityInfoTargetOp() { return qualityInfoTargetOp; }
    public void setQualityInfoTargetOp(ComparisonOperator v) { this.qualityInfoTargetOp = v; }
    public ComparisonOperator getCooperationTargetOp() { return cooperationTargetOp; }
    public void setCooperationTargetOp(ComparisonOperator v) { this.cooperationTargetOp = v; }
    public ComparisonOperator getBtclMaxDefectRateOp() { return btclMaxDefectRateOp; }
    public void setBtclMaxDefectRateOp(ComparisonOperator v) { this.btclMaxDefectRateOp = v; }
    public ComparisonOperator getIqcOkTargetOp() { return iqcOkTargetOp; }
    public void setIqcOkTargetOp(ComparisonOperator v) { this.iqcOkTargetOp = v; }
    public ComparisonOperator getOqcOkTargetOp() { return oqcOkTargetOp; }
    public void setOqcOkTargetOp(ComparisonOperator v) { this.oqcOkTargetOp = v; }
    public ComparisonOperator getIpqcTargetOp() { return ipqcTargetOp; }
    public void setIpqcTargetOp(ComparisonOperator v) { this.ipqcTargetOp = v; }
}

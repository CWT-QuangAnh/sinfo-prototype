package com.smtv.dashboard.master.defecttype.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/** Defect-type master record, mapping the V2 {@code defect_types} table. Clone of the Customer
 * reference entity plus a {@code cause_group} classification column (DESIGN/PRODUCTION/SUPPLIER). */
@Entity
@Table(name = "defect_types")
public class DefectType {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String code;

    @Column(name = "name_vi", nullable = false, length = 200)
    private String nameVi;

    @Column(name = "name_ja", length = 200)
    private String nameJa;

    @Enumerated(EnumType.STRING)
    @Column(name = "cause_group", nullable = false, length = 20)
    private CauseGroup causeGroup;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DefectTypeStatus status = DefectTypeStatus.ACTIVE;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Version
    private Integer version = 0;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getNameVi() { return nameVi; }
    public String getNameJa() { return nameJa; }
    public CauseGroup getCauseGroup() { return causeGroup; }
    public DefectTypeStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Integer getVersion() { return version; }

    public void setCode(String v) { this.code = v; }
    public void setNameVi(String v) { this.nameVi = v; }
    public void setNameJa(String v) { this.nameJa = v; }
    public void setCauseGroup(CauseGroup v) { this.causeGroup = v; }
    public void setStatus(DefectTypeStatus v) { this.status = v; }
    public void setCreatedBy(Long v) { this.createdBy = v; }
    public void setUpdatedBy(Long v) { this.updatedBy = v; }
}

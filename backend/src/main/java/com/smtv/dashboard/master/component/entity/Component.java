package com.smtv.dashboard.master.component.entity;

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

/** Component (mã linh kiện) master record, mapping the V2 {@code components} table. Differs from
 * the Customer reference: wider {@code code}/{@code name} columns, a {@code drawing_no}, and three
 * optional FKs ({@code supplier_id}, {@code category_id}, {@code customer_id}). The FKs are stored
 * as plain ids; the service resolves their codes for the response DTO. */
@Entity
@Table(name = "components")
public class Component {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String code;

    @Column(name = "name_vi", nullable = false, length = 300)
    private String nameVi;

    @Column(name = "name_ja", length = 300)
    private String nameJa;

    @Column(name = "drawing_no", length = 100)
    private String drawingNo;

    @Column(name = "supplier_id")
    private Long supplierId;

    @Column(name = "category_id")
    private Long categoryId;

    @Column(name = "customer_id")
    private Long customerId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ComponentStatus status = ComponentStatus.ACTIVE;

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
    public String getDrawingNo() { return drawingNo; }
    public Long getSupplierId() { return supplierId; }
    public Long getCategoryId() { return categoryId; }
    public Long getCustomerId() { return customerId; }
    public ComponentStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Integer getVersion() { return version; }

    public void setCode(String v) { this.code = v; }
    public void setNameVi(String v) { this.nameVi = v; }
    public void setNameJa(String v) { this.nameJa = v; }
    public void setDrawingNo(String v) { this.drawingNo = v; }
    public void setSupplierId(Long v) { this.supplierId = v; }
    public void setCategoryId(Long v) { this.categoryId = v; }
    public void setCustomerId(Long v) { this.customerId = v; }
    public void setStatus(ComponentStatus v) { this.status = v; }
    public void setCreatedBy(Long v) { this.createdBy = v; }
    public void setUpdatedBy(Long v) { this.updatedBy = v; }
}

package com.smtv.dashboard.master.oqcproduct.entity;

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

/** OQC product registry row, mapping the V60 {@code oqc_products} table. */
@Entity
@Table(name = "oqc_products")
public class OqcProduct {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "component_name", length = 200)
    private String componentName;

    @Column(name = "component_code", length = 100)
    private String componentCode;

    @Column(name = "customer_part_code", length = 100)
    private String customerPartCode;

    @Column(length = 100)
    private String model;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OqcProductStatus status = OqcProductStatus.ACTIVE;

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
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getComponentName() { return componentName; }
    public String getComponentCode() { return componentCode; }
    public String getCustomerPartCode() { return customerPartCode; }
    public String getModel() { return model; }
    public Long getCustomerId() { return customerId; }
    public OqcProductStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Integer getVersion() { return version; }

    public void setComponentName(String v) { this.componentName = v; }
    public void setComponentCode(String v) { this.componentCode = v; }
    public void setCustomerPartCode(String v) { this.customerPartCode = v; }
    public void setModel(String v) { this.model = v; }
    public void setCustomerId(Long v) { this.customerId = v; }
    public void setStatus(OqcProductStatus v) { this.status = v; }
    public void setCreatedBy(Long v) { this.createdBy = v; }
    public void setUpdatedBy(Long v) { this.updatedBy = v; }
}

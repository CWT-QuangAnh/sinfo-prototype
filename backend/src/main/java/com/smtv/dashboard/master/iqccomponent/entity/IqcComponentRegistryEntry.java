package com.smtv.dashboard.master.iqccomponent.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;

/** IQC component registry row, mapping the V64 {@code iqc_component_registry} table plus its
 *  {@code iqc_component_registry_suppliers} join (1..N NCC per code). */
@Entity
@Table(name = "iqc_component_registry")
public class IqcComponentRegistryEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 200)
    private String name;

    @Column(nullable = false, length = 100)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IqcComponentStatus status = IqcComponentStatus.ACTIVE;

    // LAZY on purpose: a paginated entity search with an EAGER collection makes Hibernate paginate in
    // memory. DTO mapping runs inside the read-only service transaction, so lazy load is safe there.
    @ElementCollection
    @CollectionTable(name = "iqc_component_registry_suppliers",
        joinColumns = @JoinColumn(name = "entry_id"))
    @Column(name = "supplier_id", nullable = false)
    private Set<Long> supplierIds = new LinkedHashSet<>();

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
    public String getName() { return name; }
    public String getCode() { return code; }
    public IqcComponentStatus getStatus() { return status; }
    public Set<Long> getSupplierIds() { return supplierIds; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Integer getVersion() { return version; }

    public void setName(String v) { this.name = v; }
    public void setCode(String v) { this.code = v; }
    public void setStatus(IqcComponentStatus v) { this.status = v; }
    public void setSupplierIds(Set<Long> v) { this.supplierIds = v; }
    public void setCreatedBy(Long v) { this.createdBy = v; }
    public void setUpdatedBy(Long v) { this.updatedBy = v; }
}

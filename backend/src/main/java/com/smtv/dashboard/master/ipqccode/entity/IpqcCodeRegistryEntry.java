package com.smtv.dashboard.master.ipqccode.entity;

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

/** IPQC code registry row, mapping the V65 {@code ipqc_code_registry} table. One ACTIVE row per
 *  (code, machine, bobin); {@code model} overrides the Excel model at ingest when non-blank. {@code bobin}
 *  (V80) splits a PIN code shared by several models: the (pin, bobin) pair names exactly one model. */
@Entity
@Table(name = "ipqc_code_registry")
public class IpqcCodeRegistryEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String code;

    @Column(length = 200)
    private String name;

    @Column(length = 60)
    private String model;

    @Column(length = 60)
    private String bobin;

    @Column(nullable = false, length = 8)
    private String machine;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IpqcCodeStatus status = IpqcCodeStatus.ACTIVE;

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

    /** The bobin as matched everywhere (ingest gate, duplicate guard, V80 unique index): trimmed,
     *  case-/dash-insensitive, with null/blank folded to "" so "no bobin" is one comparable value. */
    public static String bobinKey(String bobin) {
        return bobin == null ? "" : bobin.trim().toLowerCase(java.util.Locale.ROOT).replace("-", "");
    }

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public String getModel() { return model; }
    public String getBobin() { return bobin; }
    public String getMachine() { return machine; }
    public IpqcCodeStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Integer getVersion() { return version; }

    public void setCode(String v) { this.code = v; }
    public void setName(String v) { this.name = v; }
    public void setModel(String v) { this.model = v; }
    public void setBobin(String v) { this.bobin = v; }
    public void setMachine(String v) { this.machine = v; }
    public void setStatus(IpqcCodeStatus v) { this.status = v; }
    public void setCreatedBy(Long v) { this.createdBy = v; }
    public void setUpdatedBy(Long v) { this.updatedBy = v; }
}

package com.smtv.dashboard.master.dimension.entity;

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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Drawing-dimension spec, mapping the V2 {@code drawing_dimensions} table. The richest master
 * entity: a mandatory {@code component_id} FK, NUMERIC tolerance band guarded by the
 * {@code ck_drawing_tolerance} check ({@code tolerance_min <= nominal <= tolerance_max}), a
 * composite business key {@code (component_id, dimension_code, version)} where {@code version} is a
 * VARCHAR revision label (NOT the optimistic-lock counter), and optimistic locking on the separate
 * {@code row_version} column.
 */
@Entity
@Table(name = "drawing_dimensions")
public class DrawingDimension {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "component_id", nullable = false)
    private Long componentId;

    /** IQC stores a short drawing code ("18±0.4"); OQC stores a group-qualified "group#name" key
     *  (see {@code OqcDimensionKey}), which is why V66 widened this column to 400. */
    @Column(name = "dimension_code", nullable = false, length = 400)
    private String dimensionCode;

    @Column(name = "dimension_type", nullable = false, length = 30)
    private String dimensionType;

    @Column(name = "cavity_count", nullable = false)
    private Integer cavityCount = 1;

    // Numeric spec is optional: attribute/visual dimensions ("Ngoại quan") carry no nominal/tolerance.
    @Column(precision = 15, scale = 6)
    private BigDecimal nominal;

    @Column(name = "tolerance_min", precision = 15, scale = 6)
    private BigDecimal toleranceMin;

    @Column(name = "tolerance_max", precision = 15, scale = 6)
    private BigDecimal toleranceMax;

    /** Verbatim "Kích thước" text from the sheet (e.g. "φ11.06", "Ngoại quan"); preserved for display. */
    @Column(name = "nominal_raw", length = 100)
    private String nominalRaw;

    @Column(nullable = false, length = 10)
    private String unit = "mm";

    /** Business revision label (e.g. {@code Rev1}); part of the composite unique key, NOT OCC. */
    @Column(nullable = false, length = 20)
    private String version = "Rev1";

    @Column(name = "effective_from", nullable = false)
    private LocalDate effectiveFrom;

    @Column(name = "effective_to")
    private LocalDate effectiveTo;

    @Column(length = 500)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DimensionStatus status = DimensionStatus.ACTIVE;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    /** Optimistic-lock counter — the {@code row_version} column (the business {@code version} is a label). */
    @Version
    @Column(name = "row_version")
    private Integer rowVersion = 0;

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
    public Long getComponentId() { return componentId; }
    public String getDimensionCode() { return dimensionCode; }
    public String getDimensionType() { return dimensionType; }
    public Integer getCavityCount() { return cavityCount; }
    public BigDecimal getNominal() { return nominal; }
    public String getNominalRaw() { return nominalRaw; }
    public BigDecimal getToleranceMin() { return toleranceMin; }
    public BigDecimal getToleranceMax() { return toleranceMax; }
    public String getUnit() { return unit; }
    public String getVersion() { return version; }
    public LocalDate getEffectiveFrom() { return effectiveFrom; }
    public LocalDate getEffectiveTo() { return effectiveTo; }
    public String getNotes() { return notes; }
    public DimensionStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public Integer getRowVersion() { return rowVersion; }

    public void setComponentId(Long v) { this.componentId = v; }
    public void setDimensionCode(String v) { this.dimensionCode = v; }
    public void setDimensionType(String v) { this.dimensionType = v; }
    public void setCavityCount(Integer v) { this.cavityCount = v; }
    public void setNominal(BigDecimal v) { this.nominal = v; }
    public void setNominalRaw(String v) { this.nominalRaw = v; }
    public void setToleranceMin(BigDecimal v) { this.toleranceMin = v; }
    public void setToleranceMax(BigDecimal v) { this.toleranceMax = v; }
    public void setUnit(String v) { this.unit = v; }
    public void setVersion(String v) { this.version = v; }
    public void setEffectiveFrom(LocalDate v) { this.effectiveFrom = v; }
    public void setEffectiveTo(LocalDate v) { this.effectiveTo = v; }
    public void setNotes(String v) { this.notes = v; }
    public void setStatus(DimensionStatus v) { this.status = v; }
    public void setCreatedBy(Long v) { this.createdBy = v; }
    public void setUpdatedBy(Long v) { this.updatedBy = v; }
}

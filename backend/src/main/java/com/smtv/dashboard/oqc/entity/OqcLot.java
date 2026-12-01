package com.smtv.dashboard.oqc.entity;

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
import java.time.LocalDate;

@Entity
@Table(name = "oqc_lots")
public class OqcLot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "lot_no", nullable = false, length = 50)
    private String lotNo;

    @Column(name = "component_id", nullable = false)
    private Long componentId;

    @Column(name = "customer_id")
    private Long customerId;

    @Column(name = "line_id")
    private Long lineId;

    @Column(name = "production_date", nullable = false)
    private LocalDate productionDate;

    @Column(name = "ship_date")
    private LocalDate shipDate;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    @Column(name = "quantity_total")
    private Long quantityTotal;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OqcLotStatus status = OqcLotStatus.PENDING;

    @Column(name = "total_measurements", nullable = false)
    private int totalMeasurements;

    @Column(name = "ok_count", nullable = false)
    private int okCount;

    @Column(name = "ng_count", nullable = false)
    private int ngCount;

    @Column(name = "warn_count", nullable = false)
    private int warnCount;

    @Column(name = "model_no", length = 100)
    private String modelNo;

    @Column(name = "part_name", length = 200)
    private String partName;

    @Column(name = "part_no", length = 50)
    private String partNo;

    @Column(name = "customer_name", length = 200)
    private String customerName;

    @Column(name = "inspector_name", length = 100)
    private String inspectorName;

    @Column(name = "approver_name", length = 100)
    private String approverName;

    @Column(name = "source_file_path", length = 500)
    private String sourceFilePath;

    @Column(name = "source_row_hash", length = 64)
    private String sourceRowHash;

    @Column(name = "etl_run_id")
    private Long etlRunId;

    @Column(length = 1000)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Version
    private int version;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getLotNo() { return lotNo; }
    public Long getComponentId() { return componentId; }
    public Long getCustomerId() { return customerId; }
    public Long getLineId() { return lineId; }
    public LocalDate getProductionDate() { return productionDate; }
    public LocalDate getShipDate() { return shipDate; }
    public LocalDate getInspectionDate() { return inspectionDate; }
    public Long getQuantityTotal() { return quantityTotal; }
    public OqcLotStatus getStatus() { return status; }
    public int getTotalMeasurements() { return totalMeasurements; }
    public int getOkCount() { return okCount; }
    public int getNgCount() { return ngCount; }
    public int getWarnCount() { return warnCount; }
    public String getModelNo() { return modelNo; }
    public String getPartName() { return partName; }
    public String getPartNo() { return partNo; }
    public String getCustomerName() { return customerName; }
    public String getInspectorName() { return inspectorName; }
    public String getApproverName() { return approverName; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public String getNotes() { return notes; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public int getVersion() { return version; }

    public void setLotNo(String v) { this.lotNo = v; }
    public void setComponentId(Long v) { this.componentId = v; }
    public void setCustomerId(Long v) { this.customerId = v; }
    public void setLineId(Long v) { this.lineId = v; }
    public void setProductionDate(LocalDate v) { this.productionDate = v; }
    public void setShipDate(LocalDate v) { this.shipDate = v; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
    public void setQuantityTotal(Long v) { this.quantityTotal = v; }
    public void setStatus(OqcLotStatus v) { this.status = v; }
    public void setTotalMeasurements(int v) { this.totalMeasurements = v; }
    public void setOkCount(int v) { this.okCount = v; }
    public void setNgCount(int v) { this.ngCount = v; }
    public void setWarnCount(int v) { this.warnCount = v; }
    public void setModelNo(String v) { this.modelNo = v; }
    public void setPartName(String v) { this.partName = v; }
    public void setPartNo(String v) { this.partNo = v; }
    public void setCustomerName(String v) { this.customerName = v; }
    public void setInspectorName(String v) { this.inspectorName = v; }
    public void setApproverName(String v) { this.approverName = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
    public void setNotes(String v) { this.notes = v; }
}

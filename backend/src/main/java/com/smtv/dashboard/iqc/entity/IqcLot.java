package com.smtv.dashboard.iqc.entity;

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
@Table(name = "iqc_lots")
public class IqcLot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "lot_no", nullable = false, length = 255)
    private String lotNo;

    @Column(name = "component_id", nullable = false)
    private Long componentId;

    @Column(name = "supplier_id", nullable = false)
    private Long supplierId;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    @Column(name = "inspected_by_emp_id")
    private Long inspectedByEmpId;

    @Column(name = "verified_by_user_id")
    private Long verifiedByUserId;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IqcLotStatus status = IqcLotStatus.PENDING;

    @Column(name = "total_measurements", nullable = false)
    private int totalMeasurements;

    @Column(name = "ok_count", nullable = false)
    private int okCount;

    @Column(name = "ng_count", nullable = false)
    private int ngCount;

    @Column(name = "warn_count", nullable = false)
    private int warnCount;

    /** Inspector's "Đánh giá cuối cùng" checkbox: "OK"/"NG", or null when the source had no checkbox. */
    @Column(name = "final_verdict", length = 8)
    private String finalVerdict;

    @Column(name = "report_no", length = 40)
    private String reportNo;

    @Column(name = "source_file_path", length = 500)
    private String sourceFilePath;

    @Column(name = "inspection_mode", length = 10)
    private String inspectionMode;

    @Column(name = "rev", length = 20)
    private String rev;

    @Column(name = "part_name", length = 200)
    private String partName;

    @Column(name = "lot_quantity")
    private Long lotQuantity;

    @Column(name = "sample_quantity")
    private Integer sampleQuantity;

    @Column(name = "aql", length = 20)
    private String aql;

    @Column(name = "inspection_level", length = 20)
    private String inspectionLevel;

    @Column(name = "inspection_adjustment", length = 40)
    private String inspectionAdjustment;

    /** "Phân biệt" row-5 checkbox classification (e.g. "Nới lỏng"); null when none was ticked. */
    @Column(name = "distinction", length = 40)
    private String distinction;

    @Column(name = "room_temperature", length = 20)
    private String roomTemperature;

    @Column(name = "rohs", length = 40)
    private String rohs;

    @Column(name = "inspector_name", length = 100)
    private String inspectorName;

    @Column(name = "approver_name", length = 100)
    private String approverName;

    @Column(name = "confirmer_name", length = 100)
    private String confirmerName;

    @Column(name = "lot_nos", length = 500)
    private String lotNos;

    /**
     * Count of overflow VN continuation sheets present in the source workbook that were NOT parsed
     * (different physical layout — ambiguous cross-sheet sample identity; see IqcMeasurementParser).
     * Non-zero means this phiếu's matrix shows only the main sheet — surfaced as an honest notice (G2).
     */
    @Column(name = "overflow_sheet_count", nullable = false)
    private int overflowSheetCount;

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
    public Long getSupplierId() { return supplierId; }
    public LocalDate getInspectionDate() { return inspectionDate; }
    public Long getInspectedByEmpId() { return inspectedByEmpId; }
    public Long getVerifiedByUserId() { return verifiedByUserId; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public IqcLotStatus getStatus() { return status; }
    public int getTotalMeasurements() { return totalMeasurements; }
    public int getOkCount() { return okCount; }
    public int getNgCount() { return ngCount; }
    public int getWarnCount() { return warnCount; }
    public String getFinalVerdict() { return finalVerdict; }
    public String getReportNo() { return reportNo; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getInspectionMode() { return inspectionMode; }
    public String getRev() { return rev; }
    public String getPartName() { return partName; }
    public Long getLotQuantity() { return lotQuantity; }
    public Integer getSampleQuantity() { return sampleQuantity; }
    public String getAql() { return aql; }
    public String getInspectionLevel() { return inspectionLevel; }
    public String getInspectionAdjustment() { return inspectionAdjustment; }
    public String getDistinction() { return distinction; }
    public String getRoomTemperature() { return roomTemperature; }
    public String getRohs() { return rohs; }
    public String getInspectorName() { return inspectorName; }
    public String getApproverName() { return approverName; }
    public String getConfirmerName() { return confirmerName; }
    public String getLotNos() { return lotNos; }
    public int getOverflowSheetCount() { return overflowSheetCount; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public String getNotes() { return notes; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public int getVersion() { return version; }

    public void setLotNo(String v) { this.lotNo = v; }
    public void setComponentId(Long v) { this.componentId = v; }
    public void setSupplierId(Long v) { this.supplierId = v; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
    public void setInspectedByEmpId(Long v) { this.inspectedByEmpId = v; }
    public void setVerifiedByUserId(Long v) { this.verifiedByUserId = v; }
    public void setVerifiedAt(Instant v) { this.verifiedAt = v; }
    public void setStatus(IqcLotStatus v) { this.status = v; }
    public void setTotalMeasurements(int v) { this.totalMeasurements = v; }
    public void setOkCount(int v) { this.okCount = v; }
    public void setNgCount(int v) { this.ngCount = v; }
    public void setWarnCount(int v) { this.warnCount = v; }
    public void setFinalVerdict(String v) { this.finalVerdict = v; }
    public void setReportNo(String v) { this.reportNo = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setInspectionMode(String v) { this.inspectionMode = v; }
    public void setRev(String v) { this.rev = v; }
    public void setPartName(String v) { this.partName = v; }
    public void setLotQuantity(Long v) { this.lotQuantity = v; }
    public void setSampleQuantity(Integer v) { this.sampleQuantity = v; }
    public void setAql(String v) { this.aql = v; }
    public void setInspectionLevel(String v) { this.inspectionLevel = v; }
    public void setInspectionAdjustment(String v) { this.inspectionAdjustment = v; }
    public void setDistinction(String v) { this.distinction = v; }
    public void setRoomTemperature(String v) { this.roomTemperature = v; }
    public void setRohs(String v) { this.rohs = v; }
    public void setInspectorName(String v) { this.inspectorName = v; }
    public void setApproverName(String v) { this.approverName = v; }
    public void setConfirmerName(String v) { this.confirmerName = v; }
    public void setLotNos(String v) { this.lotNos = v; }
    public void setOverflowSheetCount(int v) { this.overflowSheetCount = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
    public void setNotes(String v) { this.notes = v; }
}

package com.smtv.dashboard.mold.cav.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;

/** One CAV-mode inspection event (lot) missing ≥1 cavity. PK is the IQC lot id (assigned). */
@Entity
@Table(name = "iqc_cav_missing_event")
public class CavMissingEvent {

    @Id
    @Column(name = "iqc_lot_id")
    private Long iqcLotId;

    @Column(name = "period_ym", nullable = false, length = 7)
    private String periodYm;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    @Column(name = "drawing_code", nullable = false, length = 100)
    private String drawingCode;

    @Column(name = "lot_no", length = 255)
    private String lotNo;

    @Column(name = "part_name")
    private String partName;

    @Column(name = "supplier_name")
    private String supplierName;

    @Column(name = "supplier_code", length = 50)
    private String supplierCode;

    @Column(name = "total_cav", nullable = false)
    private int totalCav;

    @Column(name = "defined_cavs", nullable = false)
    private String definedCavs;

    @Column(name = "measured_cavs", nullable = false)
    private String measuredCavs;

    @Column(name = "missing_cavs", nullable = false)
    private String missingCavs;

    @Column(name = "missing_count", nullable = false)
    private int missingCount;

    @Column(name = "measured_count", nullable = false)
    private int measuredCount;

    @Column(name = "cav_range", length = 40)
    private String cavRange;

    @Column(name = "frozen", nullable = false)
    private boolean frozen;

    @Column(name = "etl_run_id")
    private Long etlRunId;

    @Column(name = "computed_at", nullable = false)
    private Instant computedAt;

    public Long getIqcLotId() { return iqcLotId; }
    public void setIqcLotId(Long v) { this.iqcLotId = v; }
    public String getPeriodYm() { return periodYm; }
    public void setPeriodYm(String v) { this.periodYm = v; }
    public LocalDate getInspectionDate() { return inspectionDate; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
    public String getDrawingCode() { return drawingCode; }
    public void setDrawingCode(String v) { this.drawingCode = v; }
    public String getLotNo() { return lotNo; }
    public void setLotNo(String v) { this.lotNo = v; }
    public String getPartName() { return partName; }
    public void setPartName(String v) { this.partName = v; }
    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public String getSupplierCode() { return supplierCode; }
    public void setSupplierCode(String v) { this.supplierCode = v; }
    public int getTotalCav() { return totalCav; }
    public void setTotalCav(int v) { this.totalCav = v; }
    public String getDefinedCavs() { return definedCavs; }
    public void setDefinedCavs(String v) { this.definedCavs = v; }
    public String getMeasuredCavs() { return measuredCavs; }
    public void setMeasuredCavs(String v) { this.measuredCavs = v; }
    public String getMissingCavs() { return missingCavs; }
    public void setMissingCavs(String v) { this.missingCavs = v; }
    public int getMissingCount() { return missingCount; }
    public void setMissingCount(int v) { this.missingCount = v; }
    public int getMeasuredCount() { return measuredCount; }
    public void setMeasuredCount(int v) { this.measuredCount = v; }
    public String getCavRange() { return cavRange; }
    public void setCavRange(String v) { this.cavRange = v; }
    public boolean isFrozen() { return frozen; }
    public void setFrozen(boolean v) { this.frozen = v; }
    public Long getEtlRunId() { return etlRunId; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
    public Instant getComputedAt() { return computedAt; }
    public void setComputedAt(Instant v) { this.computedAt = v; }
}

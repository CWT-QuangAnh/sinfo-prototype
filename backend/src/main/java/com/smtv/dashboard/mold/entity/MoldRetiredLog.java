package com.smtv.dashboard.mold.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

/** One retired mold (a TOP+BOTTOM row pair of sheet 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG'). Append-only LOG:
 *  NO natural key, NO unique — the same (drawingCode, assetNo) may repeat (retired many times).
 *  Full-refreshed each ingest by {@code MoldRetiredLogWriter}. Read-only history. */
@Entity
@Table(name = "mold_retired_log")
public class MoldRetiredLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Integer stt;
    @Column(name = "supplier_name", length = 150) private String supplierName;
    @Column(name = "drawing_code", nullable = false, length = 100) private String drawingCode;
    @Column(name = "drawing_code_alt", length = 100) private String drawingCodeAlt;
    @Column(name = "design_change", length = 50) private String designChange;
    @Column(name = "part_name", length = 255) private String partName;
    @Column(length = 150) private String model;
    @Column(name = "part_type", length = 50) private String partType;
    @Column(name = "asset_no", length = 100) private String assetNo;
    @Column(name = "cav_count") private Integer cavCount;
    @Column(name = "rand_cav_text", length = 100) private String randCavText;
    @Column(name = "shots_cap") private Long shotsCap;
    @Column(name = "pcs_cap") private Long pcsCap;
    @Column(name = "received_pcs") private Long receivedPcs;
    @Column(name = "usage_ratio", precision = 6, scale = 4) private BigDecimal usageRatio;
    @Column(name = "status_text", length = 150) private String statusText;
    @Column(length = 20) private String status;
    @Column(name = "source_file_path", length = 500) private String sourceFilePath;
    @Column(name = "source_row_index") private Integer sourceRowIndex;
    @Column(name = "etl_run_id") private Long etlRunId;
    @Column(name = "imported_at", nullable = false, updatable = false) private Instant importedAt;

    @PrePersist void onCreate() { importedAt = Instant.now(); }

    public Long getId() { return id; }
    public Integer getStt() { return stt; }
    public String getSupplierName() { return supplierName; }
    public String getDrawingCode() { return drawingCode; }
    public String getDrawingCodeAlt() { return drawingCodeAlt; }
    public String getDesignChange() { return designChange; }
    public String getPartName() { return partName; }
    public String getModel() { return model; }
    public String getPartType() { return partType; }
    public String getAssetNo() { return assetNo; }
    public Integer getCavCount() { return cavCount; }
    public String getRandCavText() { return randCavText; }
    public Long getShotsCap() { return shotsCap; }
    public Long getPcsCap() { return pcsCap; }
    public Long getReceivedPcs() { return receivedPcs; }
    public BigDecimal getUsageRatio() { return usageRatio; }
    public String getStatusText() { return statusText; }
    public String getStatus() { return status; }
    public String getSourceFilePath() { return sourceFilePath; }
    public Integer getSourceRowIndex() { return sourceRowIndex; }
    public Long getEtlRunId() { return etlRunId; }

    public void setStt(Integer v) { this.stt = v; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public void setDrawingCode(String v) { this.drawingCode = v; }
    public void setDrawingCodeAlt(String v) { this.drawingCodeAlt = v; }
    public void setDesignChange(String v) { this.designChange = v; }
    public void setPartName(String v) { this.partName = v; }
    public void setModel(String v) { this.model = v; }
    public void setPartType(String v) { this.partType = v; }
    public void setAssetNo(String v) { this.assetNo = v; }
    public void setCavCount(Integer v) { this.cavCount = v; }
    public void setRandCavText(String v) { this.randCavText = v; }
    public void setShotsCap(Long v) { this.shotsCap = v; }
    public void setPcsCap(Long v) { this.pcsCap = v; }
    public void setReceivedPcs(Long v) { this.receivedPcs = v; }
    public void setUsageRatio(BigDecimal v) { this.usageRatio = v; }
    public void setStatusText(String v) { this.statusText = v; }
    public void setStatus(String v) { this.status = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setSourceRowIndex(Integer v) { this.sourceRowIndex = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

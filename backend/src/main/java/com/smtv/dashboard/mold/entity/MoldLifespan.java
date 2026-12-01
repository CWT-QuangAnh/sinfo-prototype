package com.smtv.dashboard.mold.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;

/** One active mold (a TOP+BOTTOM row pair of sheet 'UPDATE MOLD'). Raw text + numerics only — no
 *  master FKs. status is DERIVED server-side (OK/WARN/EXPIRED/UNTRACKED). Upserted in place by
 *  natural_key MOLD#<drawingCode>#<assetNo-or-rowIndex>. */
@Entity
@Table(name = "mold_lifespans")
public class MoldLifespan {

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
    @Column(nullable = false, length = 20) private String status;
    @Column(name = "supplier_id") private Long supplierId;

    @Column(name = "source_file_path", length = 500) private String sourceFilePath;
    @Column(name = "natural_key", nullable = false, length = 250) private String naturalKey;
    @Column(name = "source_row_hash", nullable = false, length = 64) private String sourceRowHash;
    @Column(name = "etl_run_id") private Long etlRunId;

    @Column(name = "imported_at", nullable = false, updatable = false) private Instant importedAt;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at") private Instant updatedAt;
    @Version private int version;

    @PrePersist void onCreate() { createdAt = importedAt = Instant.now(); }
    @PreUpdate  void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public Integer getStt() { return stt; }
    public String getSupplierName() { return supplierName; }
    public Long getSupplierId() { return supplierId; }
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
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }

    public void setStt(Integer v) { this.stt = v; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public void setSupplierId(Long v) { this.supplierId = v; }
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
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

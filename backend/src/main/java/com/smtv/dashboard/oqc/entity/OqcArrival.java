package com.smtv.dashboard.oqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;
import java.time.LocalDate;

/** One OQC production-plan line (File 1). Keyed by natural_key (OQC_PLAN#line#pro_date#rowIndex).
 *  Raw codes only — no FK to oqc_lots/master. Upserted in place by natural_key (path-independent). */
@Entity
@Table(name = "oqc_arrivals")
public class OqcArrival {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "line_code", nullable = false, length = 100) private String lineCode;
    @Column(name = "pro_plan_no", length = 50) private String proPlanNo;
    @Column(name = "drawing_no", length = 100) private String drawingNo;
    @Column(length = 20) private String ver;
    @Column(length = 100) private String model;
    @Column(name = "customer_part_no", length = 100) private String customerPartNo;
    @Column(name = "customer_code", length = 50) private String customerCode;
    @Column(name = "delivery_date") private LocalDate deliveryDate;
    @Column(name = "pro_date", nullable = false) private LocalDate proDate;
    @Column(name = "pro_qty") private Long proQty;
    // "OK" / "NG" / "CHECKING" (Đang Ktra — under inspection, no verdict yet) / null (blank)
    @Column(name = "ket_qua", length = 16) private String ketQua;

    @Column(name = "source_file_path", length = 500) private String sourceFilePath;
    @Column(name = "natural_key", nullable = false, length = 300) private String naturalKey;
    @Column(name = "source_row_hash", nullable = false, length = 64) private String sourceRowHash;
    @Column(name = "etl_run_id") private Long etlRunId;

    @Column(name = "imported_at", nullable = false, updatable = false) private Instant importedAt;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at") private Instant updatedAt;
    @Version private int version;

    @PrePersist void onCreate() { createdAt = importedAt = Instant.now(); }
    @PreUpdate  void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getLineCode() { return lineCode; }
    public String getProPlanNo() { return proPlanNo; }
    public String getDrawingNo() { return drawingNo; }
    public String getVer() { return ver; }
    public String getModel() { return model; }
    public String getCustomerPartNo() { return customerPartNo; }
    public String getCustomerCode() { return customerCode; }
    public LocalDate getDeliveryDate() { return deliveryDate; }
    public LocalDate getProDate() { return proDate; }
    public Long getProQty() { return proQty; }
    public String getKetQua() { return ketQua; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public Instant getImportedAt() { return importedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public int getVersion() { return version; }

    public void setLineCode(String v) { this.lineCode = v; }
    public void setProPlanNo(String v) { this.proPlanNo = v; }
    public void setDrawingNo(String v) { this.drawingNo = v; }
    public void setVer(String v) { this.ver = v; }
    public void setModel(String v) { this.model = v; }
    public void setCustomerPartNo(String v) { this.customerPartNo = v; }
    public void setCustomerCode(String v) { this.customerCode = v; }
    public void setDeliveryDate(LocalDate v) { this.deliveryDate = v; }
    public void setProDate(LocalDate v) { this.proDate = v; }
    public void setProQty(Long v) { this.proQty = v; }
    public void setKetQua(String v) { this.ketQua = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

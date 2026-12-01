package com.smtv.dashboard.iqc.entity;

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

/** One "Lịch hàng về" arrival line. Keyed by (source_month, stt). Supplier/component resolved
 *  best-effort and may be null — an unresolved row is still stored (never rejected). */
@Entity
@Table(name = "iqc_arrivals")
public class IqcArrival {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_month", nullable = false, length = 7)
    private String sourceMonth;
    @Column(nullable = false)
    private int stt;

    @Column(name = "ax_number", length = 60) private String axNumber;
    @Column(name = "order_no", length = 60) private String orderNo;
    @Column(name = "drawing_code", length = 60) private String drawingCode;
    @Column(name = "drawing_rev", length = 20) private String drawingRev;
    @Column(length = 255) private String description;
    @Column(name = "supplier_name", length = 255) private String supplierName;
    @Column(name = "supplier_id") private Long supplierId;
    @Column(name = "component_id") private Long componentId;

    @Column(name = "issued_date") private LocalDate issuedDate;
    @Column(name = "delivery_date") private LocalDate deliveryDate;
    @Column(name = "plan_receive_date") private LocalDate planReceiveDate;
    @Column(name = "actual_receive_date") private LocalDate actualReceiveDate;
    @Column(name = "required_date") private LocalDate requiredDate;

    @Column(name = "qty_plan") private Integer qtyPlan;
    @Column(name = "qty_actual") private Integer qtyActual;
    @Column(name = "qc_confirm", length = 60) private String qcConfirm;
    /** "OK" / "NG" / "CHECKING" (Đang Ktra) / null. */
    @Column(length = 16) private String quality;
    @Column(name = "inspection_level", length = 20) private String inspectionLevel;
    @Column(name = "id_no", length = 60) private String idNo;
    @Column(name = "data_export", length = 255) private String dataExport;
    @Column(length = 500) private String note;

    @Column(name = "dedup_key", insertable = false, updatable = false) private String dedupKey;

    @Column(name = "source_file_path", length = 500) private String sourceFilePath;
    @Column(name = "source_row_hash", nullable = false, length = 64) private String sourceRowHash;
    @Column(name = "etl_run_id") private Long etlRunId;

    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Version private long version;

    @PrePersist void onCreate() { createdAt = updatedAt = Instant.now(); }
    @PreUpdate  void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getSourceMonth() { return sourceMonth; }
    public int getStt() { return stt; }
    public String getAxNumber() { return axNumber; }
    public String getOrderNo() { return orderNo; }
    public String getDrawingCode() { return drawingCode; }
    public String getDrawingRev() { return drawingRev; }
    public String getDescription() { return description; }
    public String getSupplierName() { return supplierName; }
    public Long getSupplierId() { return supplierId; }
    public Long getComponentId() { return componentId; }
    public LocalDate getIssuedDate() { return issuedDate; }
    public LocalDate getDeliveryDate() { return deliveryDate; }
    public LocalDate getPlanReceiveDate() { return planReceiveDate; }
    public LocalDate getActualReceiveDate() { return actualReceiveDate; }
    public LocalDate getRequiredDate() { return requiredDate; }
    public Integer getQtyPlan() { return qtyPlan; }
    public Integer getQtyActual() { return qtyActual; }
    public String getQcConfirm() { return qcConfirm; }
    public String getQuality() { return quality; }
    public String getInspectionLevel() { return inspectionLevel; }
    public String getIdNo() { return idNo; }
    public String getDataExport() { return dataExport; }
    public String getNote() { return note; }
    public String getDedupKey() { return dedupKey; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public long getVersion() { return version; }

    public void setSourceMonth(String v) { this.sourceMonth = v; }
    public void setStt(int v) { this.stt = v; }
    public void setAxNumber(String v) { this.axNumber = v; }
    public void setOrderNo(String v) { this.orderNo = v; }
    public void setDrawingCode(String v) { this.drawingCode = v; }
    public void setDrawingRev(String v) { this.drawingRev = v; }
    public void setDescription(String v) { this.description = v; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public void setSupplierId(Long v) { this.supplierId = v; }
    public void setComponentId(Long v) { this.componentId = v; }
    public void setIssuedDate(LocalDate v) { this.issuedDate = v; }
    public void setDeliveryDate(LocalDate v) { this.deliveryDate = v; }
    public void setPlanReceiveDate(LocalDate v) { this.planReceiveDate = v; }
    public void setActualReceiveDate(LocalDate v) { this.actualReceiveDate = v; }
    public void setRequiredDate(LocalDate v) { this.requiredDate = v; }
    public void setQtyPlan(Integer v) { this.qtyPlan = v; }
    public void setQtyActual(Integer v) { this.qtyActual = v; }
    public void setQcConfirm(String v) { this.qcConfirm = v; }
    public void setQuality(String v) { this.quality = v; }
    public void setInspectionLevel(String v) { this.inspectionLevel = v; }
    public void setIdNo(String v) { this.idNo = v; }
    public void setDataExport(String v) { this.dataExport = v; }
    public void setNote(String v) { this.note = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

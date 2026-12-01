package com.smtv.dashboard.claim.entity;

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

/** One claim/quality-info/cooperation record (sheet 'Khiếu nại khách hàng', one row per record).
 *  Mostly raw sheet text; {@code customer_id} is the one master FK — the ETL resolves customer_name
 *  to a customer master row (auto-provisioning one when absent). Upserted in place by natural_key
 *  CLAIM#&lt;stt&gt;. */
@Entity
@Table(name = "customer_complaints")
public class CustomerComplaint {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column private Integer stt;
    @Column(nullable = false, length = 20) private String category;
    @Column(name = "product_code", length = 100) private String productCode;
    @Column(name = "customer_part_code", length = 100) private String customerPartCode;
    @Column(name = "defect_name", length = 255) private String defectName;
    @Column(name = "customer_name", length = 100) private String customerName;
    @Column(name = "customer_id") private Long customerId;
    @Column(name = "occurred_date") private LocalDate occurredDate;
    @Column(name = "lot_no", length = 100) private String lotNo;
    @Column(name = "defect_rate_text", length = 50) private String defectRateText;
    @Column(name = "defect_rate_num") private Long defectRateNum;
    @Column(name = "defect_rate_den") private Long defectRateDen;
    @Column(name = "occurrence_count", nullable = false) private Integer occurrenceCount;
    @Column(name = "total_month") private Integer totalMonth;
    @Column(name = "total_year") private Integer totalYear;

    @Column(name = "source_file_path", length = 500) private String sourceFilePath;
    @Column(name = "natural_key", nullable = false, length = 100) private String naturalKey;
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
    public String getCategory() { return category; }
    public String getProductCode() { return productCode; }
    public String getCustomerPartCode() { return customerPartCode; }
    public String getDefectName() { return defectName; }
    public String getCustomerName() { return customerName; }
    public Long getCustomerId() { return customerId; }
    public LocalDate getOccurredDate() { return occurredDate; }
    public String getLotNo() { return lotNo; }
    public String getDefectRateText() { return defectRateText; }
    public Long getDefectRateNum() { return defectRateNum; }
    public Long getDefectRateDen() { return defectRateDen; }
    public Integer getOccurrenceCount() { return occurrenceCount; }
    public Integer getTotalMonth() { return totalMonth; }
    public Integer getTotalYear() { return totalYear; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public Instant getImportedAt() { return importedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public int getVersion() { return version; }

    public void setStt(Integer v) { this.stt = v; }
    public void setCategory(String v) { this.category = v; }
    public void setProductCode(String v) { this.productCode = v; }
    public void setCustomerPartCode(String v) { this.customerPartCode = v; }
    public void setDefectName(String v) { this.defectName = v; }
    public void setCustomerName(String v) { this.customerName = v; }
    public void setCustomerId(Long v) { this.customerId = v; }
    public void setOccurredDate(LocalDate v) { this.occurredDate = v; }
    public void setLotNo(String v) { this.lotNo = v; }
    public void setDefectRateText(String v) { this.defectRateText = v; }
    public void setDefectRateNum(Long v) { this.defectRateNum = v; }
    public void setDefectRateDen(Long v) { this.defectRateDen = v; }
    public void setOccurrenceCount(Integer v) { this.occurrenceCount = v; }
    public void setTotalMonth(Integer v) { this.totalMonth = v; }
    public void setTotalYear(Integer v) { this.totalYear = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

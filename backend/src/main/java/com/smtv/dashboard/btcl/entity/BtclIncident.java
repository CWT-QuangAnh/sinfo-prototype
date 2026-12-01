package com.smtv.dashboard.btcl.entity;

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

/** One BTCL/TTCL defect incident (sheet 'BTCL', two stacked tables, one row per incident).
 *  Raw text only — no master FKs. Upserted in place by natural_key &lt;type&gt;#&lt;stt|Rrow&gt;. */
@Entity
@Table(name = "btcl_incident")
public class BtclIncident {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 4) private String type;          // BTCL | TTCL
    @Column private Integer stt;
    @Column(name = "part_code", length = 100) private String partCode;
    @Column(name = "part_name", length = 255) private String partName;
    @Column(name = "defect_name", length = 255) private String defectName;
    @Column(name = "supplier_name", length = 100) private String supplierName;
    @Column(name = "supplier_id") private Long supplierId;     // resolved FK to suppliers (master)
    @Column(name = "defect_category", length = 20) private String defectCategory;
    @Column(name = "occurred_on") private LocalDate occurredOn;
    @Column(name = "lot_no_raw", columnDefinition = "text") private String lotNoRaw;
    @Column(name = "rate_text", length = 100) private String rateText;
    @Column(length = 255) private String evaluation;
    @Column(length = 100) private String origin;
    @Column(name = "occurrence_count") private Integer occurrenceCount;
    @Column(name = "month_total") private Integer monthTotal;
    @Column(name = "year_total") private Integer yearTotal;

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
    public String getType() { return type; }
    public Integer getStt() { return stt; }
    public String getPartCode() { return partCode; }
    public String getPartName() { return partName; }
    public String getDefectName() { return defectName; }
    public String getSupplierName() { return supplierName; }
    public Long getSupplierId() { return supplierId; }
    public String getDefectCategory() { return defectCategory; }
    public LocalDate getOccurredOn() { return occurredOn; }
    public String getLotNoRaw() { return lotNoRaw; }
    public String getRateText() { return rateText; }
    public String getEvaluation() { return evaluation; }
    public String getOrigin() { return origin; }
    public Integer getOccurrenceCount() { return occurrenceCount; }
    public Integer getMonthTotal() { return monthTotal; }
    public Integer getYearTotal() { return yearTotal; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public Instant getImportedAt() { return importedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public int getVersion() { return version; }

    public void setType(String v) { this.type = v; }
    public void setStt(Integer v) { this.stt = v; }
    public void setPartCode(String v) { this.partCode = v; }
    public void setPartName(String v) { this.partName = v; }
    public void setDefectName(String v) { this.defectName = v; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public void setSupplierId(Long v) { this.supplierId = v; }
    public void setDefectCategory(String v) { this.defectCategory = v; }
    public void setOccurredOn(LocalDate v) { this.occurredOn = v; }
    public void setLotNoRaw(String v) { this.lotNoRaw = v; }
    public void setRateText(String v) { this.rateText = v; }
    public void setEvaluation(String v) { this.evaluation = v; }
    public void setOrigin(String v) { this.origin = v; }
    public void setOccurrenceCount(Integer v) { this.occurrenceCount = v; }
    public void setMonthTotal(Integer v) { this.monthTotal = v; }
    public void setYearTotal(Integer v) { this.yearTotal = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

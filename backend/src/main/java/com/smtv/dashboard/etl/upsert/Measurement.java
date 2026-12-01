package com.smtv.dashboard.etl.upsert;

import com.smtv.dashboard.etl.validate.Judgment;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Generic normalized reading row (deviation D3: one table for all sources in the skeleton).
 * Identity is the unique {@code (source_type, natural_key)} pair; {@code sourceRowHash} detects
 * content change for idempotent upsert.
 */
@Entity
@Table(name = "measurements")
public class Measurement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_type", nullable = false, length = 50)
    private String sourceType;

    @Column(name = "natural_key", nullable = false, length = 300)
    private String naturalKey;

    @Column(name = "drawing_code", length = 100)
    private String drawingCode;

    @Column(name = "lot_no", length = 50)
    private String lotNo;

    @Column(name = "dimension_code", length = 50)
    private String dimensionCode;

    @Column(name = "cavity_no")
    private Integer cavityNo;

    @Column(name = "measure_seq", nullable = false)
    private int measureSeq;

    @Column(precision = 15, scale = 6)
    private BigDecimal value;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Judgment judgment;

    @Column(name = "measured_at", nullable = false)
    private LocalDate measuredAt;

    @Column(name = "source_file_path", length = 500)
    private String sourceFilePath;

    @Column(name = "source_row_hash", nullable = false, length = 64)
    private String sourceRowHash;

    @Column(name = "etl_run_id")
    private Long etlRunId;

    @Column(name = "imported_at", nullable = false, updatable = false)
    private Instant importedAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @PrePersist
    void onCreate() { if (importedAt == null) importedAt = Instant.now(); }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getSourceType() { return sourceType; }
    public String getNaturalKey() { return naturalKey; }
    public String getDrawingCode() { return drawingCode; }
    public String getLotNo() { return lotNo; }
    public String getDimensionCode() { return dimensionCode; }
    public Integer getCavityNo() { return cavityNo; }
    public int getMeasureSeq() { return measureSeq; }
    public BigDecimal getValue() { return value; }
    public Judgment getJudgment() { return judgment; }
    public LocalDate getMeasuredAt() { return measuredAt; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Long getEtlRunId() { return etlRunId; }
    public Instant getImportedAt() { return importedAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setSourceType(String v) { this.sourceType = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setDrawingCode(String v) { this.drawingCode = v; }
    public void setLotNo(String v) { this.lotNo = v; }
    public void setDimensionCode(String v) { this.dimensionCode = v; }
    public void setCavityNo(Integer v) { this.cavityNo = v; }
    public void setMeasureSeq(int v) { this.measureSeq = v; }
    public void setValue(BigDecimal v) { this.value = v; }
    public void setJudgment(Judgment v) { this.judgment = v; }
    public void setMeasuredAt(LocalDate v) { this.measuredAt = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

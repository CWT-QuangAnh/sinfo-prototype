package com.smtv.dashboard.oqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Surrogate PK. The DB PK is composite (id, inspection_date), required by range partitioning on
 * inspection_date; Hibernate maps only this surrogate id. Measurements are delete-by-lot then
 * re-insert (Task 6) — never updated in place. Exactly one of value/valueText is set (XOR).
 */
@Entity
@Table(name = "oqc_measurements")
public class OqcMeasurement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "oqc_lot_id", nullable = false)
    private Long oqcLotId;

    @Column(name = "drawing_dim_id")
    private Long drawingDimId;

    @Column(name = "oqc_lot_item_id")
    private Long oqcLotItemId;

    @Column(name = "cavity_no", nullable = false)
    private int cavityNo;

    @Column(name = "measure_seq", nullable = false)
    private int measureSeq;

    @Column(name = "value")
    private BigDecimal value;

    @Column(name = "value_text", length = 50)
    private String valueText;

    @Column(name = "sample_verdict", length = 10)
    private String sampleVerdict; // OK|WARN|NG|null — the inspector's per-sample ○/△/✕ glyph

    @Column(name = "natural_key", nullable = false, length = 300)
    private String naturalKey;

    @Column(name = "source_row_hash", nullable = false, length = 64)
    private String sourceRowHash;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    public Long getId() { return id; }
    public Long getOqcLotId() { return oqcLotId; }
    public Long getDrawingDimId() { return drawingDimId; }
    public Long getOqcLotItemId() { return oqcLotItemId; }
    public int getCavityNo() { return cavityNo; }
    public int getMeasureSeq() { return measureSeq; }
    public BigDecimal getValue() { return value; }
    public String getValueText() { return valueText; }
    public String getSampleVerdict() { return sampleVerdict; }
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }
    public LocalDate getInspectionDate() { return inspectionDate; }

    public void setOqcLotId(Long v) { this.oqcLotId = v; }
    public void setDrawingDimId(Long v) { this.drawingDimId = v; }
    public void setOqcLotItemId(Long v) { this.oqcLotItemId = v; }
    public void setCavityNo(int v) { this.cavityNo = v; }
    public void setMeasureSeq(int v) { this.measureSeq = v; }
    public void setValue(BigDecimal v) { this.value = v; }
    public void setValueText(String v) { this.valueText = v; }
    public void setSampleVerdict(String v) { this.sampleVerdict = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
}

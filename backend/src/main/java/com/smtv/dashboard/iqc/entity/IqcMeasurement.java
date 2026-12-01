package com.smtv.dashboard.iqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "iqc_measurements")
public class IqcMeasurement {

    /**
     * Surrogate PK. The DB PK is composite (id, inspection_date), required by range
     * partitioning on inspection_date; Hibernate maps only this surrogate id. Queries
     * that filter by id must also include inspection_date for partition pruning.
     * Measurements are delete-by-lot then re-insert (Task 10) — never updated in place.
     */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "iqc_lot_id", nullable = false)
    private Long iqcLotId;

    @Column(name = "drawing_dim_id", nullable = false)
    private Long drawingDimId;

    @Column(name = "cavity_no", nullable = false)
    private int cavityNo;

    @Column(name = "measure_seq", nullable = false)
    private int measureSeq;

    /** LOTNO-mode: the col-A lot label this sample belongs to (e.g. "112826"). Null in CAV mode
     *  and for rows ingested before the column existed. */
    @Column(name = "lot_no", length = 50)
    private String lotNo;

    @Column(name = "value")                 // was nullable=false — DEV-4 made it nullable
    private BigDecimal value;

    @Column(name = "value_text", length = 50)
    private String valueText;

    @Column(name = "natural_key", nullable = false, length = 300)
    private String naturalKey;

    @Column(name = "source_row_hash", nullable = false, length = 64)
    private String sourceRowHash;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    public Long getId() { return id; }
    public Long getIqcLotId() { return iqcLotId; }
    public Long getDrawingDimId() { return drawingDimId; }
    public int getCavityNo() { return cavityNo; }
    public int getMeasureSeq() { return measureSeq; }
    public String getLotNo() { return lotNo; }
    public BigDecimal getValue() { return value; }
    public String getValueText() { return valueText; }
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }
    public LocalDate getInspectionDate() { return inspectionDate; }

    public void setIqcLotId(Long v) { this.iqcLotId = v; }
    public void setDrawingDimId(Long v) { this.drawingDimId = v; }
    public void setCavityNo(int v) { this.cavityNo = v; }
    public void setMeasureSeq(int v) { this.measureSeq = v; }
    public void setLotNo(String v) { this.lotNo = v; }
    public void setValue(BigDecimal v) { this.value = v; }
    public void setValueText(String v) { this.valueText = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
}

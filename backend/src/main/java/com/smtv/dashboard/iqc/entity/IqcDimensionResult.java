package com.smtv.dashboard.iqc.entity;

import com.smtv.dashboard.etl.validate.Judgment;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "iqc_dimension_results")
public class IqcDimensionResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "iqc_lot_id", nullable = false)
    private Long iqcLotId;

    @Column(name = "drawing_dim_id", nullable = false)
    private Long drawingDimId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Judgment verdict;

    @Column(name = "verdict_symbol", length = 4)
    private String verdictSymbol;

    /** "Mục" row name (e.g. "Chiều rộng") — the discriminating per-position matrix sub-label. */
    @Column(name = "dimension_name", length = 100)
    private String dimensionName;

    /** Human tolerance notation as printed on the sheet ("±0.03", "+0.02/-0.03"). */
    @Column(name = "tolerance_raw", length = 40)
    private String toleranceRaw;

    /** Parsed lower bound of the window this lot was graded against — null when not gradeable. */
    @Column(name = "tolerance_min")
    private java.math.BigDecimal toleranceMin;

    /** Parsed upper bound of the window this lot was graded against — null when not gradeable. */
    @Column(name = "tolerance_max")
    private java.math.BigDecimal toleranceMax;

    /** Where the window came from: FILE (this workbook), MASTER (fallback), NONE (glyph only) — V70. */
    @Enumerated(EnumType.STRING)
    @Column(name = "tolerance_source", nullable = false, length = 10)
    private ToleranceSource toleranceSource = ToleranceSource.NONE;

    /** 1-based matrix page (position-set group) this dimension belongs to — see V15. */
    @Column(name = "sheet_page", nullable = false)
    private int sheetPage = 1;

    public Long getId() { return id; }
    public Long getIqcLotId() { return iqcLotId; }
    public Long getDrawingDimId() { return drawingDimId; }
    public Judgment getVerdict() { return verdict; }
    public String getVerdictSymbol() { return verdictSymbol; }
    public String getDimensionName() { return dimensionName; }
    public String getToleranceRaw() { return toleranceRaw; }
    public java.math.BigDecimal getToleranceMin() { return toleranceMin; }
    public java.math.BigDecimal getToleranceMax() { return toleranceMax; }
    public ToleranceSource getToleranceSource() { return toleranceSource; }
    public int getSheetPage() { return sheetPage; }

    public void setIqcLotId(Long v) { this.iqcLotId = v; }
    public void setDrawingDimId(Long v) { this.drawingDimId = v; }
    public void setVerdict(Judgment v) { this.verdict = v; }
    public void setVerdictSymbol(String v) { this.verdictSymbol = v; }
    public void setDimensionName(String v) { this.dimensionName = v; }
    public void setToleranceRaw(String v) { this.toleranceRaw = v; }
    public void setToleranceMin(java.math.BigDecimal v) { this.toleranceMin = v; }
    public void setToleranceMax(java.math.BigDecimal v) { this.toleranceMax = v; }
    public void setToleranceSource(ToleranceSource v) { this.toleranceSource = v; }
    public void setSheetPage(int v) { this.sheetPage = v; }
}

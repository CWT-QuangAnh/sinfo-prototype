package com.smtv.dashboard.iqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * One row of the inspector-authored "Hiện Tượng / Mã lỗi" defect-summary table (VN sheet rows 8–14).
 * The authoritative Log-tab source — never derived from per-sample isOk. Re-inserted per lot on every
 * ingest (delete-by-lot then insert), mirroring {@link IqcDimensionResult}.
 */
@Entity
@Table(name = "iqc_defects")
public class IqcDefect {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "iqc_lot_id", nullable = false)
    private Long iqcLotId;

    @Column(name = "ordinal", nullable = false)
    private int ordinal;

    @Column(name = "position", length = 20)
    private String position;

    @Column(name = "spec_raw", length = 60)
    private String specRaw;

    @Column(name = "phenomenon", length = 500)
    private String phenomenon;

    @Column(name = "code")
    private Integer code;

    @Column(name = "scope", length = 60)
    private String scope;

    @Column(name = "defect_count")
    private Integer defectCount;

    /** 1-based matrix page this defect's position belongs to — drives the Log "Trang" column (G11). */
    @Column(name = "sheet_page", nullable = false)
    private int sheetPage = 1;

    public Long getId() { return id; }
    public Long getIqcLotId() { return iqcLotId; }
    public int getOrdinal() { return ordinal; }
    public String getPosition() { return position; }
    public String getSpecRaw() { return specRaw; }
    public String getPhenomenon() { return phenomenon; }
    public Integer getCode() { return code; }
    public String getScope() { return scope; }
    public Integer getDefectCount() { return defectCount; }
    public int getSheetPage() { return sheetPage; }

    public void setIqcLotId(Long v) { this.iqcLotId = v; }
    public void setOrdinal(int v) { this.ordinal = v; }
    public void setPosition(String v) { this.position = v; }
    public void setSpecRaw(String v) { this.specRaw = v; }
    public void setPhenomenon(String v) { this.phenomenon = v; }
    public void setCode(Integer v) { this.code = v; }
    public void setScope(String v) { this.scope = v; }
    public void setDefectCount(Integer v) { this.defectCount = v; }
    public void setSheetPage(int v) { this.sheetPage = v; }
}

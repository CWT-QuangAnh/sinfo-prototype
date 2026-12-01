package com.smtv.dashboard.ipqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;

@Entity
@Table(name = "ipqc_inspection_items")
public class IpqcInspectionItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "lot_id", nullable = false)
    private Long lotId;

    @Column(name = "ordinal", nullable = false)
    private int ordinal;

    @Column(name = "stt", length = 8)
    private String stt;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "item_type", nullable = false, length = 8)
    private String itemType;

    @Column(name = "std_text", length = 200)
    private String stdText;

    @Column(name = "tool", length = 120)
    private String tool;

    @Column(name = "unit", length = 16)
    private String unit;

    @Column(name = "nominal", precision = 12, scale = 4)
    private BigDecimal nominal;

    @Column(name = "lsl", precision = 12, scale = 4)
    private BigDecimal lsl;

    @Column(name = "usl", precision = 12, scale = 4)
    private BigDecimal usl;

    @Column(name = "verdict", length = 4)
    private String verdict;

    public Long getId() { return id; }
    public Long getLotId() { return lotId; }
    public int getOrdinal() { return ordinal; }
    public String getStt() { return stt; }
    public String getName() { return name; }
    public String getItemType() { return itemType; }
    public String getStdText() { return stdText; }
    public String getTool() { return tool; }
    public String getUnit() { return unit; }
    public BigDecimal getNominal() { return nominal; }
    public BigDecimal getLsl() { return lsl; }
    public BigDecimal getUsl() { return usl; }
    public String getVerdict() { return verdict; }

    public void setLotId(Long v) { this.lotId = v; }
    public void setOrdinal(int v) { this.ordinal = v; }
    public void setStt(String v) { this.stt = v; }
    public void setName(String v) { this.name = v; }
    public void setItemType(String v) { this.itemType = v; }
    public void setStdText(String v) { this.stdText = v; }
    public void setTool(String v) { this.tool = v; }
    public void setUnit(String v) { this.unit = v; }
    public void setNominal(BigDecimal v) { this.nominal = v; }
    public void setLsl(BigDecimal v) { this.lsl = v; }
    public void setUsl(BigDecimal v) { this.usl = v; }
    public void setVerdict(String v) { this.verdict = v; }
}

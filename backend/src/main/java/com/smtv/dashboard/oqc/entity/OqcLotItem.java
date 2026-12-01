package com.smtv.dashboard.oqc.entity;

import com.smtv.dashboard.etl.validate.Judgment;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** One File-2 inspection item, snapshotted per lot (the phiếu's sheet row). Decoupled from the
 *  shared drawing_dimensions master; drawingDimId is set only when a numeric item resolves. */
@Entity
@Table(name = "oqc_lot_items")
public class OqcLotItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "oqc_lot_id", nullable = false)
    private Long oqcLotId;

    @Column(name = "source_row", nullable = false)
    private int sourceRow;

    @Column(name = "seq", nullable = false)
    private int seq;

    @Column(name = "group_name", length = 120)
    private String groupName;

    @Column(name = "item_name", nullable = false, length = 200)
    private String itemName;

    @Column(name = "spec_raw", length = 200)
    private String specRaw;

    @Column(name = "method", length = 120)
    private String method;

    @Column(name = "item_type", nullable = false, length = 10)
    private String itemType; // DIM | CHECK

    @Column(name = "drawing_dim_id")
    private Long drawingDimId;

    @Enumerated(EnumType.STRING)
    @Column(name = "verdict", length = 10)
    private Judgment verdict;

    @Column(name = "verdict_symbol", length = 4)
    private String verdictSymbol;

    @Column(name = "natural_key", nullable = false, length = 300)
    private String naturalKey;

    @Column(name = "source_row_hash", nullable = false, length = 64)
    private String sourceRowHash;

    public Long getId() { return id; }
    public Long getOqcLotId() { return oqcLotId; }
    public int getSourceRow() { return sourceRow; }
    public int getSeq() { return seq; }
    public String getGroupName() { return groupName; }
    public String getItemName() { return itemName; }
    public String getSpecRaw() { return specRaw; }
    public String getMethod() { return method; }
    public String getItemType() { return itemType; }
    public Long getDrawingDimId() { return drawingDimId; }
    public Judgment getVerdict() { return verdict; }
    public String getVerdictSymbol() { return verdictSymbol; }
    public String getNaturalKey() { return naturalKey; }
    public String getSourceRowHash() { return sourceRowHash; }

    public void setOqcLotId(Long v) { this.oqcLotId = v; }
    public void setSourceRow(int v) { this.sourceRow = v; }
    public void setSeq(int v) { this.seq = v; }
    public void setGroupName(String v) { this.groupName = v; }
    public void setItemName(String v) { this.itemName = v; }
    public void setSpecRaw(String v) { this.specRaw = v; }
    public void setMethod(String v) { this.method = v; }
    public void setItemType(String v) { this.itemType = v; }
    public void setDrawingDimId(Long v) { this.drawingDimId = v; }
    public void setVerdict(Judgment v) { this.verdict = v; }
    public void setVerdictSymbol(String v) { this.verdictSymbol = v; }
    public void setNaturalKey(String v) { this.naturalKey = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
}

package com.smtv.dashboard.ipqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;

@Entity
@Table(name = "ipqc_lots")
public class IpqcLot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "machine", nullable = false, length = 8)
    private String machine;

    @Column(name = "sku", nullable = false, length = 60)
    private String sku;

    @Column(name = "model", length = 60)
    private String model;

    @Column(name = "inspection_date", nullable = false)
    private LocalDate inspectionDate;

    @Column(name = "shift", length = 16)
    private String shift;

    @Column(name = "seq", nullable = false)
    private int seq = 0;

    @Column(name = "warn_count", nullable = false)
    private int warnCount = 0;

    @Column(name = "operator", length = 60)
    private String operator;

    @Column(name = "verdict", nullable = false, length = 4)
    private String verdict;

    @Column(name = "form_code", length = 40)
    private String formCode;

    // Part of uk_ipqc_lots — NOT NULL so the unique key keeps deduplicating ("" = unknown).
    @Column(name = "machine_no", nullable = false, length = 16)
    private String machineNo = "";

    @Column(name = "confirmed_by", length = 60)
    private String confirmedBy;

    // The PIN sheet's two "Bản vẽ …" header labels. sku holds only whichever of them won, so the phiếu
    // header cannot tell the pair apart from it. Null on the other machines — their sheets have neither.
    @Column(name = "bobin_drawing_no", length = 60)
    private String bobinDrawingNo;

    @Column(name = "pin_drawing_no", length = 60)
    private String pinDrawingNo;

    // Machine-specific lot-level fields with no column of their own (GRIND lot no, ...).
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "extra", columnDefinition = "jsonb")
    private Map<String, Object> extra;

    @Column(name = "source_file_path", length = 500)
    private String sourceFilePath;

    @Column(name = "source_row_hash", length = 64)
    private String sourceRowHash;

    @Column(name = "imported_at", nullable = false)
    private Instant importedAt;

    @Column(name = "etl_run_id")
    private Long etlRunId;

    public Long getId() { return id; }
    public String getMachine() { return machine; }
    public String getSku() { return sku; }
    public String getModel() { return model; }
    public LocalDate getInspectionDate() { return inspectionDate; }
    public String getShift() { return shift; }
    public int getSeq() { return seq; }
    public int getWarnCount() { return warnCount; }
    public String getOperator() { return operator; }
    public String getVerdict() { return verdict; }
    public String getFormCode() { return formCode; }
    public String getMachineNo() { return machineNo; }
    public String getConfirmedBy() { return confirmedBy; }
    public String getBobinDrawingNo() { return bobinDrawingNo; }
    public String getPinDrawingNo() { return pinDrawingNo; }
    public Map<String, Object> getExtra() { return extra; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getSourceRowHash() { return sourceRowHash; }
    public Instant getImportedAt() { return importedAt; }
    public Long getEtlRunId() { return etlRunId; }

    public void setMachine(String v) { this.machine = v; }
    public void setSku(String v) { this.sku = v; }
    public void setModel(String v) { this.model = v; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
    public void setShift(String v) { this.shift = v; }
    public void setSeq(int seq) { this.seq = seq; }
    public void setWarnCount(int v) { this.warnCount = v; }
    public void setOperator(String v) { this.operator = v; }
    public void setVerdict(String v) { this.verdict = v; }
    public void setFormCode(String v) { this.formCode = v; }
    public void setMachineNo(String v) { this.machineNo = v; }
    public void setConfirmedBy(String v) { this.confirmedBy = v; }
    public void setBobinDrawingNo(String v) { this.bobinDrawingNo = v; }
    public void setPinDrawingNo(String v) { this.pinDrawingNo = v; }
    public void setExtra(Map<String, Object> v) { this.extra = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setSourceRowHash(String v) { this.sourceRowHash = v; }
    public void setImportedAt(Instant v) { this.importedAt = v; }
    public void setEtlRunId(Long v) { this.etlRunId = v; }
}

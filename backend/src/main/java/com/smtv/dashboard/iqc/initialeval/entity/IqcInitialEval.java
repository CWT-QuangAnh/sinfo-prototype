package com.smtv.dashboard.iqc.initialeval.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "iqc_initial_eval")
public class IqcInitialEval {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "supplier_id")
    private Long supplierId;

    @Column(name = "component_id")
    private Long componentId;

    @Column(name = "supplier_name", nullable = false)
    private String supplierName;

    @Column(name = "drawing_no", nullable = false)
    private String drawingNo;

    @Column(name = "part_name")
    private String partName;

    private String rev;

    @Column(name = "inspection_date")
    private LocalDate inspectionDate;

    @Column(name = "overall_verdict")
    private String overallVerdict;

    private String classification;

    @Column(name = "production_method")
    private String productionMethod;

    @Column(name = "measure_temp")
    private String measureTemp;

    private String inspector;

    private String approver;

    @Column(name = "source_file")
    private String sourceFile;

    @Column(name = "ingested_at")
    private Instant ingestedAt = Instant.now();

    public Long getId() { return id; }
    public Long getSupplierId() { return supplierId; }
    public Long getComponentId() { return componentId; }
    public String getSupplierName() { return supplierName; }
    public String getDrawingNo() { return drawingNo; }
    public String getPartName() { return partName; }
    public String getRev() { return rev; }
    public LocalDate getInspectionDate() { return inspectionDate; }
    public String getOverallVerdict() { return overallVerdict; }
    public String getClassification() { return classification; }
    public String getProductionMethod() { return productionMethod; }
    public String getMeasureTemp() { return measureTemp; }
    public String getInspector() { return inspector; }
    public String getApprover() { return approver; }
    public String getSourceFile() { return sourceFile; }
    public Instant getIngestedAt() { return ingestedAt; }

    public void setSupplierId(Long v) { this.supplierId = v; }
    public void setComponentId(Long v) { this.componentId = v; }
    public void setSupplierName(String v) { this.supplierName = v; }
    public void setDrawingNo(String v) { this.drawingNo = v; }
    public void setPartName(String v) { this.partName = v; }
    public void setRev(String v) { this.rev = v; }
    public void setInspectionDate(LocalDate v) { this.inspectionDate = v; }
    public void setOverallVerdict(String v) { this.overallVerdict = v; }
    public void setClassification(String v) { this.classification = v; }
    public void setProductionMethod(String v) { this.productionMethod = v; }
    public void setMeasureTemp(String v) { this.measureTemp = v; }
    public void setInspector(String v) { this.inspector = v; }
    public void setApprover(String v) { this.approver = v; }
    public void setSourceFile(String v) { this.sourceFile = v; }
    public void setIngestedAt(Instant v) { this.ingestedAt = v; }
}

package com.smtv.dashboard.iqc.initialeval.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "iqc_initial_eval_item")
public class IqcInitialEvalItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "eval_id", nullable = false)
    private Long evalId;

    @Column(name = "no")
    private Integer no;

    @Column(name = "spec_nominal")
    private String specNominal;

    @Column(name = "tolerance_raw")
    private String toleranceRaw;

    @Column(name = "tool")
    private String tool;

    @Column(name = "spec_upper")
    private String specUpper;

    @Column(name = "spec_lower")
    private String specLower;

    @Column(name = "limit_upper")
    private String limitUpper;

    @Column(name = "limit_lower")
    private String limitLower;

    @Column(name = "ordinal", nullable = false)
    private Integer ordinal;

    public Long getId() { return id; }
    public Long getEvalId() { return evalId; }
    public Integer getNo() { return no; }
    public String getSpecNominal() { return specNominal; }
    public String getToleranceRaw() { return toleranceRaw; }
    public String getTool() { return tool; }
    public String getSpecUpper() { return specUpper; }
    public String getSpecLower() { return specLower; }
    public String getLimitUpper() { return limitUpper; }
    public String getLimitLower() { return limitLower; }
    public Integer getOrdinal() { return ordinal; }

    public void setEvalId(Long v) { this.evalId = v; }
    public void setNo(Integer v) { this.no = v; }
    public void setSpecNominal(String v) { this.specNominal = v; }
    public void setToleranceRaw(String v) { this.toleranceRaw = v; }
    public void setTool(String v) { this.tool = v; }
    public void setSpecUpper(String v) { this.specUpper = v; }
    public void setSpecLower(String v) { this.specLower = v; }
    public void setLimitUpper(String v) { this.limitUpper = v; }
    public void setLimitLower(String v) { this.limitLower = v; }
    public void setOrdinal(Integer v) { this.ordinal = v; }
}

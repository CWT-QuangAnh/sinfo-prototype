package com.smtv.dashboard.iqc.initialeval.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "iqc_initial_eval_cavity")
public class IqcInitialEvalCavity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "item_id", nullable = false)
    private Long itemId;

    @Column(name = "cavity_label")
    private String cavityLabel;

    @Column(name = "cavity_no")
    private Integer cavityNo;

    @Column(name = "samples", columnDefinition = "numeric[]")
    @org.hibernate.annotations.Array(length = 5)
    private BigDecimal[] samples;

    @Column(name = "verdict_symbol")
    private String verdictSymbol;

    @Column(name = "ordinal", nullable = false)
    private Integer ordinal;

    public Long getId() { return id; }
    public Long getItemId() { return itemId; }
    public String getCavityLabel() { return cavityLabel; }
    public Integer getCavityNo() { return cavityNo; }
    public BigDecimal[] getSamples() { return samples; }
    public String getVerdictSymbol() { return verdictSymbol; }
    public Integer getOrdinal() { return ordinal; }

    public void setItemId(Long v) { this.itemId = v; }
    public void setCavityLabel(String v) { this.cavityLabel = v; }
    public void setCavityNo(Integer v) { this.cavityNo = v; }
    public void setSamples(BigDecimal[] v) { this.samples = v; }
    public void setVerdictSymbol(String v) { this.verdictSymbol = v; }
    public void setOrdinal(Integer v) { this.ordinal = v; }
}

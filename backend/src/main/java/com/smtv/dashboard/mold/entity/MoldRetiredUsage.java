package com.smtv.dashboard.mold.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;

/** One monthly/annual usage point of a retired mold (child of mold_retired_log via retired_log_id).
 *  No JPA relationship — raw columns, mirroring the vertical's FK-free entity style; the cascade is
 *  enforced at the DB level. cumulativeRatio may exceed 1.0 (mold used past its rated life). */
@Entity
@Table(name = "mold_retired_usage")
public class MoldRetiredUsage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "retired_log_id", nullable = false) private Long retiredLogId;
    @Column(name = "period_year", nullable = false) private Integer periodYear;
    @Column(name = "period_month") private Integer periodMonth;
    @Column(name = "delivered_pcs") private Long deliveredPcs;
    @Column(name = "cumulative_ratio", precision = 7, scale = 4) private BigDecimal cumulativeRatio;

    public Long getId() { return id; }
    public Long getRetiredLogId() { return retiredLogId; }
    public Integer getPeriodYear() { return periodYear; }
    public Integer getPeriodMonth() { return periodMonth; }
    public Long getDeliveredPcs() { return deliveredPcs; }
    public BigDecimal getCumulativeRatio() { return cumulativeRatio; }

    public void setRetiredLogId(Long v) { this.retiredLogId = v; }
    public void setPeriodYear(Integer v) { this.periodYear = v; }
    public void setPeriodMonth(Integer v) { this.periodMonth = v; }
    public void setDeliveredPcs(Long v) { this.deliveredPcs = v; }
    public void setCumulativeRatio(BigDecimal v) { this.cumulativeRatio = v; }
}

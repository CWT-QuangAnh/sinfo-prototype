package com.smtv.dashboard.ph.entity;

import jakarta.persistence.*;
import java.time.Instant;

/** Single-row snapshot (id is always 1) holding the latest STP/WWTP pH reading for the Wall readout. */
@Entity
@Table(name = "ph_reading")
public class PhReading {
    @Id
    private Integer id;                 // always 1 (singleton, no generation)

    @Column(name = "read_at")
    private Instant readAt;

    @Column(name = "ph_stp_value")
    private Double phStpValue;

    @Column(name = "ph_wwtp_value")
    private Double phWwtpValue;

    protected PhReading() {}

    public Integer getId() { return id; }
    public Instant getReadAt() { return readAt; }
    public Double getPhStpValue() { return phStpValue; }
    public Double getPhWwtpValue() { return phWwtpValue; }

    public void setReadAt(Instant readAt) { this.readAt = readAt; }
    public void setPhStpValue(Double phStpValue) { this.phStpValue = phStpValue; }
    public void setPhWwtpValue(Double phWwtpValue) { this.phWwtpValue = phWwtpValue; }
}

package com.smtv.dashboard.ph.entity;

import jakarta.persistence.*;
import java.time.Instant;

/** One row per reading timestamp (both systems' values). Full history, keyed by read_at. */
@Entity
@Table(name = "ph_reading_history")
public class PhReadingHistory {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "read_at", nullable = false, unique = true)
    private Instant readAt;

    @Column(name = "ph_stp_value")
    private Double phStpValue;

    @Column(name = "ph_wwtp_value")
    private Double phWwtpValue;

    protected PhReadingHistory() {}

    public PhReadingHistory(Instant readAt, Double phStpValue, Double phWwtpValue) {
        this.readAt = readAt;
        this.phStpValue = phStpValue;
        this.phWwtpValue = phWwtpValue;
    }

    public Long getId() { return id; }
    public Instant getReadAt() { return readAt; }
    public Double getPhStpValue() { return phStpValue; }
    public Double getPhWwtpValue() { return phWwtpValue; }

    public void setPhStpValue(Double phStpValue) { this.phStpValue = phStpValue; }
    public void setPhWwtpValue(Double phWwtpValue) { this.phWwtpValue = phWwtpValue; }
}

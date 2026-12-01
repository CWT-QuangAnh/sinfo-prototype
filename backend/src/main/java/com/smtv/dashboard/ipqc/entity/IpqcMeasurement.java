package com.smtv.dashboard.ipqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;

@Entity
@Table(name = "ipqc_measurements")
public class IpqcMeasurement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "item_id", nullable = false)
    private Long itemId;

    @Column(name = "reading_index", nullable = false)
    private int readingIndex;

    @Column(name = "value", nullable = false, precision = 12, scale = 4)
    private BigDecimal value;

    public Long getId() { return id; }
    public Long getItemId() { return itemId; }
    public int getReadingIndex() { return readingIndex; }
    public BigDecimal getValue() { return value; }

    public void setItemId(Long v) { this.itemId = v; }
    public void setReadingIndex(int v) { this.readingIndex = v; }
    public void setValue(BigDecimal v) { this.value = v; }
}

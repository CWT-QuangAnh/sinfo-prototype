package com.smtv.dashboard.dkmt.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Enumerated;
import jakarta.persistence.EnumType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;

import java.time.Instant;

/** One area's alert bounds for one {@link Season}. NULL min/max = no bound that side
 *  (e.g. "Dưới 29°C" → tempMin null, tempMax 29). Admin-owned master data. */
@Entity
@Table(name = "dkmt_area_threshold",
       uniqueConstraints = @UniqueConstraint(name = "uk_dkmt_threshold_area_season",
                                             columnNames = {"area_id", "season"}))
public class DkmtAreaThreshold {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "area_id", nullable = false) private Long areaId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8) private Season season;

    @Column(name = "temp_min") private Double tempMin;
    @Column(name = "temp_max") private Double tempMax;
    @Column(name = "humidity_min") private Integer humidityMin;
    @Column(name = "humidity_max") private Integer humidityMax;

    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at") private Instant updatedAt;
    @Version private int version;

    @PrePersist void onCreate() { createdAt = Instant.now(); }
    @PreUpdate  void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public Long getAreaId() { return areaId; }
    public Season getSeason() { return season; }
    public Double getTempMin() { return tempMin; }
    public Double getTempMax() { return tempMax; }
    public Integer getHumidityMin() { return humidityMin; }
    public Integer getHumidityMax() { return humidityMax; }

    public void setAreaId(Long v) { this.areaId = v; }
    public void setSeason(Season v) { this.season = v; }
    public void setTempMin(Double v) { this.tempMin = v; }
    public void setTempMax(Double v) { this.tempMax = v; }
    public void setHumidityMin(Integer v) { this.humidityMin = v; }
    public void setHumidityMax(Integer v) { this.humidityMax = v; }
}

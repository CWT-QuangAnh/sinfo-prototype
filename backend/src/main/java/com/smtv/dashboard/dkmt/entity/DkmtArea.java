package com.smtv.dashboard.dkmt.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/** One environmental-monitoring area (khu vực) for the ĐKMT wall tile (Block 08).
 *  Master data: each area binds a physical sensor (via {@code sensorCode}) to a wall label
 *  ({@code code}). {@code temperature}/{@code humidity} hold the latest reading pushed by the
 *  sensor integration — null until the first reading arrives. */
@Entity
@Table(name = "dkmt_area")
public class DkmtArea {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Sensor binding key — the id used to fetch readings from the sensor API. */
    @Column(name = "sensor_code", nullable = false, length = 100) private String sensorCode;

    /** Khoá payload MQTT (KIZA gửi "sensor 1", "sensor 3-1", …) — TÁCH RIÊNG khỏi sensor_code:
     *  sensor_code là danh tính thiết bị Kiza (HTTP) do DkmtDeviceProvisioner sở hữu, mqtt_key là
     *  danh tính giao vận MQTT. Nullable cho tới khi provisioner điền, hoặc trước khi seed/backfill. */
    @Column(name = "mqtt_key", length = 100) private String mqttKey;

    /** Full area name (tên KV), e.g. "Tổ 1 — Nhà máy 1". */
    @Column(nullable = false, length = 255) private String name;

    /** Short wall label (mã KV) shown on the tile, e.g. "T1·NM1". */
    @Column(nullable = false, length = 50) private String code;

    /** Factory code for grouping, e.g. "NM1" (nullable until provisioned/seeded). */
    @Column(length = 20) private String factory;

    /** Floor code for grouping, e.g. "T1" (nullable until provisioned/seeded). */
    @Column(length = 20) private String floor;

    /** Latest temperature reading in °C (null until first reading). */
    @Column private Double temperature;

    /** Latest relative-humidity reading in % (null until first reading). */
    @Column private Double humidity;

    /** Wall display order (ascending). */
    @Column(name = "display_order", nullable = false) private int displayOrder;

    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at") private Instant updatedAt;
    @Version private int version;

    @PrePersist void onCreate() { createdAt = Instant.now(); }
    @PreUpdate  void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getSensorCode() { return sensorCode; }
    public String getMqttKey() { return mqttKey; }
    public String getName() { return name; }
    public String getCode() { return code; }
    public String getFactory() { return factory; }
    public String getFloor() { return floor; }
    public Double getTemperature() { return temperature; }
    public Double getHumidity() { return humidity; }
    public int getDisplayOrder() { return displayOrder; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public int getVersion() { return version; }

    public void setSensorCode(String v) { this.sensorCode = v; }
    public void setMqttKey(String v) { this.mqttKey = v; }
    public void setName(String v) { this.name = v; }
    public void setCode(String v) { this.code = v; }
    public void setFactory(String v) { this.factory = v; }
    public void setFloor(String v) { this.floor = v; }
    public void setTemperature(Double v) { this.temperature = v; }
    public void setHumidity(Double v) { this.humidity = v; }
    public void setDisplayOrder(int v) { this.displayOrder = v; }
}

package com.smtv.dashboard.dkmt.kiza;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/** Kiza (Kizai IOT) ingestion config under {@code smtv.dkmt.kiza.*}. {@code enabled} is the master
 *  switch for the poll scheduler. {@code devices} is the single source of truth for which sensors
 *  are read and how each binds to a wall area — edit the list (env/yml) to add/remove a device.
 *  Secrets ({@code baseUrl}/{@code username}/{@code password}) are env-supplied in prod. */
@ConfigurationProperties(prefix = "smtv.dkmt.kiza")
public record KizaProperties(
    boolean enabled,
    String baseUrl,
    String username,
    String password,
    int pollIntervalSeconds,
    int lookbackSeconds,
    List<Device> devices
) {
    public KizaProperties {
        if (pollIntervalSeconds <= 0) pollIntervalSeconds = 300;   // 5 min
        if (lookbackSeconds <= 0) lookbackSeconds = 3600;          // 1 h telemetry window
        if (devices == null) devices = List.of();
    }

    /** One configured sensor: its Kiza {@code deviceId} bound to a wall area ({@code name} short
     *  area label, {@code code} stable id) grouped under {@code factory}·{@code floor}, at display
     *  {@code order}. {@code mqttKey} is the SEPARATE MQTT payload key (KIZA's "sensor 1", …) — the
     *  provisioner writes it to {@code dkmt_area.mqtt_key}, never to {@code sensor_code}. */
    public record Device(String deviceId, String name, String code,
                         String factory, String floor, int order, String mqttKey) {}
}

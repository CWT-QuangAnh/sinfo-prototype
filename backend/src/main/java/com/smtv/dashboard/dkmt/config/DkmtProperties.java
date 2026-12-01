package com.smtv.dashboard.dkmt.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** ĐKMT thresholds under {@code smtv.dkmt.*}. Drive both the wall footer "range" labels and the
 *  per-area alert flag. Global (not per-area), matching the single footer on the tile. Defaults
 *  mirror the mockup: T 20–26 °C, H 45–60 %. */
@ConfigurationProperties(prefix = "smtv.dkmt")
public record DkmtProperties(
    int tempMin,
    int tempMax,
    int humidityMin,
    int humidityMax
) {
    public DkmtProperties {
        if (tempMin <= 0) tempMin = 20;
        if (tempMax <= 0) tempMax = 26;
        if (humidityMin <= 0) humidityMin = 45;
        if (humidityMax <= 0) humidityMax = 60;
    }
}

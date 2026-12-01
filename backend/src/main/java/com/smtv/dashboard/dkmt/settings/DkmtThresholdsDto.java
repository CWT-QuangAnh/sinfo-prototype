package com.smtv.dashboard.dkmt.settings;

import java.util.List;

/** Payload for {@code GET/PUT /api/settings/dkmt-thresholds}. {@code season} is the currently
 *  active season (read-only context for the UI). Each {@code Area} carries both seasons' bounds;
 *  a null bound means "no limit that side". */
public record DkmtThresholdsDto(String season, List<Area> areas) {

    public record Area(Long id, String name, String factory, String floor, Bounds cold, Bounds hot) {}

    public record Bounds(Double tempMin, Double tempMax, Integer humidityMin, Integer humidityMax) {}
}

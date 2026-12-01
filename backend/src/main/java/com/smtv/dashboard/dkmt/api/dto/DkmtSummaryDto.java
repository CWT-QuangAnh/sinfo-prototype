package com.smtv.dashboard.dkmt.api.dto;

import java.util.List;

/** ĐKMT wall summary: a flat list of per-area readings + the active alert {@code season}
 *  ("COLD"|"HOT") + the factory {@code condensation} verdict ("OK"|"NG"|null = chưa có tin nào).
 *  The FE mapper groups sensors by {@code factory}·{@code floor}. */
public record DkmtSummaryDto(List<Sensor> sensors, String season, String condensation) {

    /** {@code id} is the area's stable code; {@code name} the display label; {@code factory}/{@code floor}
     *  drive grouping; {@code alert} = reading out of the current-season bounds. */
    public record Sensor(String id, String name, String factory, String floor,
                         Double temp, Double humidity, boolean alert) {}
}

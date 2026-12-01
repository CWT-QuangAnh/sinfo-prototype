package com.smtv.dashboard.ipqc.settings;

import jakarta.validation.constraints.NotNull;

/** Payload for {@code GET/PUT /api/settings/ipqc-display}. */
public record IpqcDisplayDto(@NotNull Boolean showNg) {
}

package com.smtv.dashboard.mold.settings;

import jakarta.validation.constraints.NotNull;

/** Payload for {@code GET/PUT /api/settings/mold-display}. */
public record MoldDisplayDto(@NotNull MoldTilePriority tilePriority, @NotNull Boolean showExpiredCard) {
}

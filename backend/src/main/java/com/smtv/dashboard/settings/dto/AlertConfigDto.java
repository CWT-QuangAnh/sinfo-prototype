package com.smtv.dashboard.settings.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * NG-alert configuration payload for {@code GET/PUT /api/settings/alerts}: the master switch plus
 * the full recipient list. The PUT replaces the entire recipient list in one transaction.
 */
public record AlertConfigDto(
        @NotNull Boolean ngMailEnabled,
        @NotNull @Valid List<AlertRecipientDto> recipients
) {
}

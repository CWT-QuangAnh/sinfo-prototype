package com.smtv.dashboard.settings.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * One NG-mail recipient row. {@code id} is null for rows added client-side that haven't been
 * persisted yet; the alerts save replaces the whole list, so it is informational on the way in.
 */
public record AlertRecipientDto(
        Long id,
        @NotBlank @Size(max = 200) String fullName,
        @NotBlank @Email @Size(max = 255) String email,
        @Size(max = 200) String department,
        @NotNull Boolean receiveNgMail
) {
}

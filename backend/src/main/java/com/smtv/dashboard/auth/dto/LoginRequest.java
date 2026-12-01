package com.smtv.dashboard.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// The identifier field is named `username` (wire/E2E contract) but the backend resolves it against
// username OR email, so its bounds must fit an email (up to 200 chars) — not the old 50-char cap.
// The password is only checked for presence here (@NotBlank) and then matched against the stored
// hash — login must NOT impose any length rule, or it would reject valid accounts whose password
// pre-dates (or differs from) the current create-account policy. Password strength is governed at
// account creation, not at login.
public record LoginRequest(
    @NotBlank @Size(min = 3, max = 200) String username,
    @NotBlank String password
) {}

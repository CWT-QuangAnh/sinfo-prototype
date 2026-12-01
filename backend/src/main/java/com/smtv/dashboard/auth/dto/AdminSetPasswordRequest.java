package com.smtv.dashboard.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Admin-supplied new password for ANOTHER account (password reset from the Phân quyền screen).
 *  No old-password check (that is the self-service change-password flow); the new password must meet
 *  the same strength policy as account creation ({@link CreateAccountRequest}). BCrypt-hashed; never logged. */
public record AdminSetPasswordRequest(
        @NotBlank @Size(min = 6, max = 72) String password
) {}

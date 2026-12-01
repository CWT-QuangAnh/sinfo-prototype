package com.smtv.dashboard.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Admin-supplied new account. {@code role} is parsed to {@link AccountRole} in the service
 *  (Enums.parse → 400 on a bad value). Password is BCrypt-hashed; never logged. */
public record CreateAccountRequest(
        @NotBlank @Size(max = 50) String username,
        @NotBlank @Size(max = 200) String fullName,
        @NotBlank @Email @Size(max = 200) String email,
        @NotBlank String role,
        @NotBlank @Size(min = 6, max = 72) String password
) {}

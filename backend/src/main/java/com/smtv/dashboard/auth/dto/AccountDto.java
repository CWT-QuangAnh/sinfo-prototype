package com.smtv.dashboard.auth.dto;

import java.time.Instant;

/** One account row. {@code admin} is derived (role code == ADMIN); {@code role} is the raw DB code. */
public record AccountDto(
        Long id,
        String username,
        String fullName,
        String email,
        String role,
        boolean admin,
        String status,
        Instant lastLoginAt
) {}

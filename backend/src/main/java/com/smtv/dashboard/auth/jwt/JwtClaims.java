package com.smtv.dashboard.auth.jwt;

public record JwtClaims(
    Long userId, String username, String fullName, String role, String locale
) {}

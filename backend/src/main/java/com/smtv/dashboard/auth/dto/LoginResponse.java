package com.smtv.dashboard.auth.dto;

public record LoginResponse(
    String accessToken, long accessTokenExpiresIn, UserProfile user
) {}

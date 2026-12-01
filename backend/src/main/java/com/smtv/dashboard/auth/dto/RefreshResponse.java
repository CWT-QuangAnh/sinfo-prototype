package com.smtv.dashboard.auth.dto;

public record RefreshResponse(String accessToken, long accessTokenExpiresIn) {}

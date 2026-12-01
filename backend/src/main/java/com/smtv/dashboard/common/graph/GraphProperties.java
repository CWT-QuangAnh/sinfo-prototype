package com.smtv.dashboard.common.graph;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Shared Microsoft Graph auth config under {@code smtv.graph.*}, consumed by BOTH the NG-alert mail
 * sender and the OneDrive ETL client. {@code authMode} selects how the {@code TokenCredential} is built:
 * {@code "app-only"} (default — client-credentials, needs {@code clientSecret} + admin-consented
 * application permissions) or {@code "password"} (ROPC public-client; needs {@code username}/{@code
 * password} of an MFA-exempt account, no secret). One account/app drives both surfaces.
 */
@ConfigurationProperties(prefix = "smtv.graph")
public record GraphProperties(
    String authMode,
    String tenantId,
    String clientId,
    String clientSecret,
    String username,
    String password
) {
    public GraphProperties {
        if (authMode == null || authMode.isBlank()) authMode = "app-only";
    }
}

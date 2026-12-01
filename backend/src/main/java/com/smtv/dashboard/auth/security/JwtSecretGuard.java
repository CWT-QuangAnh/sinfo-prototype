package com.smtv.dashboard.auth.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Fails application startup if the JWT signing secret is left at the built-in development default
 * in any profile other than {@code dev}/{@code test}.
 *
 * <p>The default in {@code application.yml} ({@code ${JWT_SECRET:...}}) exists only so the app boots
 * out-of-the-box for local development. It is public in the repository, so shipping it to a real
 * environment would let anyone forge an access token (e.g. {@code role=ADMIN}) signed with a known
 * key. Requiring an explicit {@code JWT_SECRET} outside dev/test closes that hole at boot rather
 * than at request time — a misconfiguration becomes a loud startup failure, not a silent breach.
 */
@Component
public class JwtSecretGuard {

    /** Mirrors the default in {@code application.yml}; must never be the live secret in prod. */
    static final String DEV_DEFAULT_SECRET =
        "dev-only-secret-replace-in-prod-with-256-bit-value-aaaaaaaa";

    public JwtSecretGuard(@Value("${smtv.jwt.secret}") String secret, Environment env) {
        if (!env.matchesProfiles("dev", "test") && DEV_DEFAULT_SECRET.equals(secret)) {
            throw new IllegalStateException(
                "JWT_SECRET must be set to a production value; the built-in dev default is not "
                    + "permitted outside the dev/test profiles");
        }
    }
}

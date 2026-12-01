package com.smtv.dashboard.auth.service;

import com.smtv.dashboard.auth.entity.RefreshToken;
import com.smtv.dashboard.auth.repository.RefreshTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class RefreshTokenService {

    private final RefreshTokenRepository repo;
    private final Duration expire;
    private final Duration grace;
    private final SecureRandom random = new SecureRandom();

    public RefreshTokenService(RefreshTokenRepository repo,
                               @Value("${smtv.jwt.refresh-expire-days}") long expireDays,
                               @Value("${smtv.jwt.refresh-grace-seconds:10}") long graceSeconds) {
        this.repo = repo;
        this.expire = Duration.ofDays(expireDays);
        this.grace = Duration.ofSeconds(graceSeconds);
    }

    @Transactional
    public String issue(Long userId, String userAgent, String ip) {
        byte[] raw = new byte[32];
        random.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);

        RefreshToken rt = new RefreshToken();
        rt.setUserId(userId);
        rt.setTokenHash(sha256(token));
        rt.setExpiresAt(Instant.now().plus(expire));
        rt.setUserAgent(userAgent);
        rt.setIpAddress(ip);
        repo.save(rt);
        return token;
    }

    /**
     * Validates the presented refresh token and rotates it: a live (non-revoked, non-expired)
     * token is marked revoked and returned, so the caller can issue a fresh token. An expired or
     * unknown token yields {@link Optional#empty()} — the caller maps that to 401.
     *
     * <p>Theft vs. concurrency: browser tabs share one cookie jar, so a reload across tabs (or
     * React StrictMode's double boot) legitimately replays the SAME token before the rotated one
     * propagates. To let those coexist, a token rotated within the {@code grace} window is honored
     * (the caller mints a fresh sibling) rather than punished. Only reuse of a token rotated LONGER
     * AGO than the window is the canonical theft signal — then the whole family (every still-active
     * token for that user) is revoked so neither thief nor victim keeps a usable session. Rotation
     * is an atomic compare-and-set ({@code revokeIfActive}); losing that race means a concurrent
     * caller revoked this very token microseconds ago, which is always within grace, so it is
     * honored too.
     */
    @Transactional
    public Optional<RefreshToken> validateAndRotate(String token, String userAgent, String ip) {
        Optional<RefreshToken> found = repo.findByTokenHash(sha256(token));
        if (found.isEmpty()) {
            return Optional.empty();
        }
        RefreshToken rt = found.get();
        if (rt.getRevokedAt() != null) {
            // Already rotated: honor a concurrent/duplicate refresh within the grace window
            // (multi-tab / reload race), but treat a late reuse as theft. The theft response
            // DELETES the whole family rather than revoking it — a revoke would stamp the siblings
            // with revokedAt=now, which this very grace check would then honor on immediate reuse,
            // letting the attacker keep the session. Deletion leaves nothing to grace-honor.
            if (rt.getRevokedAt().isAfter(Instant.now().minus(grace))) {
                return Optional.of(rt);
            }
            repo.deleteAllForUser(rt.getUserId());
            return Optional.empty();
        }
        if (!rt.getExpiresAt().isAfter(Instant.now())) {
            return Optional.empty();
        }
        // Atomic single-use rotation. Winning (rotated == 1) is the normal path; losing
        // (rotated == 0) means a concurrent caller just rotated this same token — the benign tab
        // race — so honor it too instead of revoking the family.
        repo.revokeIfActive(rt.getId(), Instant.now());
        return Optional.of(rt);
    }

    /**
     * Full revocation of every refresh token for a user (logout, password change, deactivation).
     * Deletes rather than flags revoked: a flagged row carries {@code revokedAt = now}, which the
     * rotation grace window would honor on immediate reuse — so a flag would let a just-logged-out
     * token still refresh for a few seconds. Deletion closes that window.
     */
    @Transactional
    public void revokeAllForUser(Long userId) {
        repo.deleteAllForUser(userId);
    }

    public Duration expireDuration() { return expire; }

    private String sha256(String s) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(s.getBytes());
            return HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

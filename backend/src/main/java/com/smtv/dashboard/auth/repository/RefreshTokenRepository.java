package com.smtv.dashboard.auth.repository;

import com.smtv.dashboard.auth.entity.RefreshToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {
    Optional<RefreshToken> findByTokenHash(String hash);

    /**
     * Hard-deletes every refresh token for a user — the response to both intentional full
     * revocation (logout, password change, deactivation) and detected theft. A plain revoke would
     * leave rows stamped {@code revokedAt = now}, which the rotation grace window would then honor
     * on immediate reuse — letting a just-revoked (or stolen) token still refresh for a few seconds.
     * Deletion leaves nothing to grace-honor, forcing a fresh login.
     */
    @Modifying
    @Query("DELETE FROM RefreshToken r WHERE r.userId = :userId")
    int deleteAllForUser(@Param("userId") Long userId);

    /**
     * Atomic single-use rotation: revoke exactly one token only if it is still active. The returned
     * row count is 1 for the caller that wins the race and 0 for any concurrent caller racing the
     * same token, which the service treats as a reuse signal.
     */
    @Modifying
    @Query("UPDATE RefreshToken r SET r.revokedAt = :now WHERE r.id = :id AND r.revokedAt IS NULL")
    int revokeIfActive(@Param("id") UUID id, @Param("now") Instant now);
}

package com.smtv.dashboard.auth.service;

import com.smtv.dashboard.auth.entity.User;
import com.smtv.dashboard.auth.entity.UserStatus;
import com.smtv.dashboard.auth.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

/**
 * Persists failed-login bookkeeping (incrementing failed_attempts, locking the account) in its
 * OWN transaction.
 *
 * <p>Why a separate bean with {@link Propagation#REQUIRES_NEW}: a failed login throws
 * {@code BadCredentialsException} from {@code AuthService.login}, which marks that transaction for
 * rollback. If the counter increment ran in the same transaction it would be rolled back too and
 * lockout could never accumulate. Running it in a new, independently-committed transaction makes
 * the increment survive the rejection — which is exactly what lockout depends on.
 */
@Service
public class LoginFailureRecorder {

    private final UserRepository userRepo;
    private final int maxFailedAttempts;
    private final Duration lockoutDuration;

    public LoginFailureRecorder(UserRepository userRepo,
                                @Value("${smtv.auth.max-failed-attempts}") int maxFailedAttempts,
                                @Value("${smtv.auth.lockout-minutes}") long lockoutMinutes) {
        this.userRepo = userRepo;
        this.maxFailedAttempts = maxFailedAttempts;
        this.lockoutDuration = Duration.ofMinutes(lockoutMinutes);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(Long userId) {
        User user = userRepo.findById(userId).orElseThrow();
        // If a prior lock has already expired, this failure begins a FRESH count instead of
        // immediately re-locking on the first post-expiry mistake (the counter is otherwise only
        // ever reset by a successful login, which a user who keeps mistyping can never reach).
        if (user.getStatus() == UserStatus.LOCKED
            && user.getLockedUntil() != null
            && user.getLockedUntil().isBefore(Instant.now())) {
            user.setStatus(UserStatus.ACTIVE);
            user.setFailedAttempts(0);
            user.setLockedUntil(null);
        }
        user.setFailedAttempts(user.getFailedAttempts() + 1);
        if (user.getFailedAttempts() >= maxFailedAttempts) {
            user.setStatus(UserStatus.LOCKED);
            user.setLockedUntil(Instant.now().plus(lockoutDuration));
        }
        userRepo.save(user);
    }
}

package com.smtv.dashboard.auth.service;

import com.smtv.dashboard.auth.dto.ChangePasswordRequest;
import com.smtv.dashboard.auth.dto.LoginRequest;
import com.smtv.dashboard.auth.dto.LoginResponse;
import com.smtv.dashboard.auth.dto.UserProfile;
import com.smtv.dashboard.auth.entity.User;
import com.smtv.dashboard.auth.entity.UserStatus;
import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.auth.jwt.JwtService;
import com.smtv.dashboard.auth.repository.UserRepository;
import com.smtv.dashboard.auth.security.PermissionResolver;
import com.smtv.dashboard.common.exception.BusinessException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class AuthService {

    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwt;
    private final AuditService audit;
    private final LoginFailureRecorder failureRecorder;
    private final RefreshTokenService refreshTokens;
    private final PermissionResolver permissions;

    public AuthService(UserRepository userRepo, PasswordEncoder passwordEncoder, JwtService jwt,
                       AuditService audit, LoginFailureRecorder failureRecorder,
                       RefreshTokenService refreshTokens, PermissionResolver permissions) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwt = jwt;
        this.audit = audit;
        this.failureRecorder = failureRecorder;
        this.refreshTokens = refreshTokens;
        this.permissions = permissions;
    }

    @Transactional
    public LoginResponse login(LoginRequest req, String ip, String userAgent) {
        // The login form submits an email, but seeded/test accounts authenticate by username — accept either.
        User user = userRepo.findByUsernameOrEmailIgnoreCase(req.username())
            .orElseThrow(() -> new BadCredentialsException("invalid"));

        // A live lockout rejects login even when the password is correct, until it expires.
        if (user.getStatus() == UserStatus.LOCKED
            && user.getLockedUntil() != null
            && user.getLockedUntil().isAfter(Instant.now())) {
            audit.record("LOGIN_LOCKED", user.getId(), ip, userAgent);
            throw new LockedException("locked");
        }

        // A deactivated account must never authenticate, even with the correct password.
        if (user.getStatus() == UserStatus.INACTIVE) {
            audit.record("LOGIN_DISABLED", user.getId(), ip, userAgent);
            throw new DisabledException("disabled");
        }

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            // Persist the failed attempt + audit in their own transactions so they survive the
            // BadCredentialsException rollback below (lockout depends on the counter persisting).
            failureRecorder.recordFailure(user.getId());
            audit.record("LOGIN_FAILED", user.getId(), ip, userAgent);
            throw new BadCredentialsException("invalid");
        }

        // success: clear counters, lift any expired lock, stamp last login
        user.setFailedAttempts(0);
        user.setLockedUntil(null);
        if (user.getStatus() == UserStatus.LOCKED) user.setStatus(UserStatus.ACTIVE);
        user.setLastLoginAt(Instant.now());
        userRepo.save(user);

        audit.record("LOGIN_SUCCESS", user.getId(), ip, userAgent);

        String token = jwt.issueAccessToken(new JwtClaims(
            user.getId(), user.getUsername(), user.getFullName(),
            user.getRole().getCode(), user.getLocale()));

        return new LoginResponse(token, jwt.accessExpireSeconds(), toProfile(user));
    }

    public UserProfile currentUserProfile(Long userId) {
        return toProfile(userRepo.findById(userId).orElseThrow());
    }

    /**
     * Loads the profile for a token refresh, rejecting any account that is no longer {@code ACTIVE}
     * (deactivated or locked since login). This is what stops a disabled or locked user from
     * silently renewing access for the remainder of the 30-day refresh window.
     */
    public UserProfile activeUserProfileOrThrow(Long userId) {
        User u = userRepo.findById(userId)
            .orElseThrow(() -> new BadCredentialsException("invalid refresh token"));
        if (u.getStatus() != UserStatus.ACTIVE) {
            throw new DisabledException("disabled");
        }
        return toProfile(u);
    }

    private UserProfile toProfile(User u) {
        String roleCode = u.getRole().getCode();
        return new UserProfile(u.getId(), u.getUsername(), u.getFullName(),
            u.getEmail(), roleCode, u.getLocale(),
            List.copyOf(permissions.forRole(roleCode)));
    }

    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest req) {
        if (!req.newPassword().equals(req.confirmPassword())) {
            throw new BusinessException("VALIDATION_PASSWORD_MISMATCH",
                "error.password.mismatch", "passwords don't match");
        }
        User u = userRepo.findById(userId).orElseThrow();
        if (!passwordEncoder.matches(req.oldPassword(), u.getPasswordHash())) {
            throw new BusinessException("AUTH_INVALID_OLD_PASSWORD",
                "error.auth.invalid_old_password", "old password incorrect");
        }
        // A password change must actually change the credential — reusing the same password
        // (e.g. the seeded default) is rejected.
        if (passwordEncoder.matches(req.newPassword(), u.getPasswordHash())) {
            throw new BusinessException("AUTH_PASSWORD_REUSED",
                "error.auth.password_reused", "new password must differ from the old one");
        }
        u.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepo.save(u);
        // Invalidate every existing session so a credential reset evicts any token stolen earlier.
        refreshTokens.revokeAllForUser(userId);
    }
}

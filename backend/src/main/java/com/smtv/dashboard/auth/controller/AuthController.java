package com.smtv.dashboard.auth.controller;

import com.smtv.dashboard.auth.dto.ChangePasswordRequest;
import com.smtv.dashboard.auth.dto.LoginRequest;
import com.smtv.dashboard.auth.dto.LoginResponse;
import com.smtv.dashboard.auth.dto.RefreshResponse;
import com.smtv.dashboard.auth.dto.UserProfile;
import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.auth.jwt.JwtService;
import com.smtv.dashboard.auth.service.AuthService;
import com.smtv.dashboard.auth.service.RefreshTokenService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String REFRESH_COOKIE = "refreshToken";
    private static final String REFRESH_COOKIE_PATH = "/api/auth";

    private final AuthService authService;
    private final RefreshTokenService refreshSvc;
    private final JwtService jwtService;
    private final boolean cookieSecure;

    public AuthController(AuthService authService, RefreshTokenService refreshSvc, JwtService jwtService,
                          @org.springframework.beans.factory.annotation.Value("${smtv.auth.cookie-secure}")
                          boolean cookieSecure) {
        this.authService = authService;
        this.refreshSvc = refreshSvc;
        this.jwtService = jwtService;
        this.cookieSecure = cookieSecure;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiEnvelope<LoginResponse>> login(
            @Valid @RequestBody LoginRequest req,
            HttpServletRequest http,
            HttpServletResponse resp) {
        LoginResponse body = authService.login(req, http.getRemoteAddr(), http.getHeader("User-Agent"));

        String refresh = refreshSvc.issue(
            body.user().id(),
            http.getHeader("User-Agent"),
            http.getRemoteAddr());
        resp.addCookie(refreshCookie(refresh, (int) refreshSvc.expireDuration().toSeconds()));

        return ResponseEntity.ok(ApiEnvelope.ok(body));
    }

    @GetMapping("/me")
    public ApiEnvelope<UserProfile> me(@AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(authService.currentUserProfile(claims.userId()));
    }

    @PostMapping("/refresh")
    public ApiEnvelope<RefreshResponse> refresh(
            @CookieValue(value = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletRequest http,
            HttpServletResponse resp) {
        if (refreshToken == null) {
            throw new BadCredentialsException("no refresh token");
        }
        var rt = refreshSvc.validateAndRotate(refreshToken, http.getHeader("User-Agent"), http.getRemoteAddr())
            .orElseThrow(() -> new BadCredentialsException("invalid refresh token"));

        // Re-check account status on every refresh so a since-deactivated/locked user can't keep
        // minting access tokens for the full refresh window.
        var user = authService.activeUserProfileOrThrow(rt.getUserId());
        String access = jwtService.issueAccessToken(new JwtClaims(
            user.id(), user.username(), user.fullName(), user.role(), user.locale()));

        String newRefresh = refreshSvc.issue(user.id(),
            http.getHeader("User-Agent"), http.getRemoteAddr());
        resp.addCookie(refreshCookie(newRefresh, (int) refreshSvc.expireDuration().toSeconds()));

        return ApiEnvelope.ok(new RefreshResponse(access, jwtService.accessExpireSeconds()));
    }

    @PostMapping("/logout")
    public ApiEnvelope<Void> logout(@AuthenticationPrincipal JwtClaims claims,
                                    HttpServletResponse resp) {
        refreshSvc.revokeAllForUser(claims.userId());
        resp.addCookie(refreshCookie("", 0));
        return ApiEnvelope.ok(null);
    }

    @PostMapping("/change-password")
    public ApiEnvelope<Void> changePassword(
            @AuthenticationPrincipal JwtClaims claims,
            @Valid @RequestBody ChangePasswordRequest req) {
        authService.changePassword(claims.userId(), req);
        return ApiEnvelope.ok(null);
    }

    private Cookie refreshCookie(String value, int maxAgeSeconds) {
        Cookie cookie = new Cookie(REFRESH_COOKIE, value);
        cookie.setHttpOnly(true);
        cookie.setSecure(cookieSecure); // driven by smtv.auth.cookie-secure (true by default; false in dev/test)
        cookie.setPath(REFRESH_COOKIE_PATH);
        cookie.setMaxAge(maxAgeSeconds);
        return cookie;
    }
}

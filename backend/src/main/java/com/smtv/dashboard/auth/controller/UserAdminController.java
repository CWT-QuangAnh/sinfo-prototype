package com.smtv.dashboard.auth.controller;

import com.smtv.dashboard.auth.dto.AccountDto;
import com.smtv.dashboard.auth.dto.AdminSetPasswordRequest;
import com.smtv.dashboard.auth.dto.CreateAccountRequest;
import com.smtv.dashboard.auth.dto.UpdateRoleRequest;
import com.smtv.dashboard.auth.dto.UpdateStatusRequest;
import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.auth.service.UserAdminService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Account & permission management ({@code /api/users}). Mọi endpoint cần quyền {@code settings.account.manage}. */
@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasAuthority('PERM_settings.account.manage')")
public class UserAdminController {

    private final UserAdminService svc;

    public UserAdminController(UserAdminService svc) {
        this.svc = svc;
    }

    @GetMapping
    public ApiEnvelope<List<AccountDto>> list() {
        return ApiEnvelope.ok(svc.list());
    }

    @PostMapping
    public ResponseEntity<ApiEnvelope<AccountDto>> create(@Valid @RequestBody CreateAccountRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiEnvelope.ok(svc.create(req)));
    }

    @PatchMapping("/{id}/role")
    public ApiEnvelope<AccountDto> changeRole(
            @PathVariable Long id,
            @Valid @RequestBody UpdateRoleRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.changeRole(id, req.role(), claims.userId()));
    }

    @PatchMapping("/{id}/status")
    public ApiEnvelope<AccountDto> setStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStatusRequest req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.setStatus(id, req.status(), claims.userId()));
    }

    @PatchMapping("/{id}/password")
    public ApiEnvelope<AccountDto> resetPassword(
            @PathVariable Long id,
            @Valid @RequestBody AdminSetPasswordRequest req) {
        return ApiEnvelope.ok(svc.resetPassword(id, req.password()));
    }

    @DeleteMapping("/{id}")
    public ApiEnvelope<Void> delete(@PathVariable Long id, @AuthenticationPrincipal JwtClaims claims) {
        svc.delete(id, claims.userId());
        return ApiEnvelope.ok(null);
    }
}

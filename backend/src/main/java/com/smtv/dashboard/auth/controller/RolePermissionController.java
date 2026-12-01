package com.smtv.dashboard.auth.controller;

import com.smtv.dashboard.auth.dto.RoleMatrixDto;
import com.smtv.dashboard.auth.dto.RoleWithPermissionsDto;
import com.smtv.dashboard.auth.dto.UpdateRolePermissionsRequest;
import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.auth.service.RolePermissionService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Ma trận vai trò → quyền ({@code /api/settings/roles}).
 *
 * <p>CỐ Ý gate bằng {@code hasRole('ADMIN')} chứ không bằng một mã quyền: nếu quyền "sửa phân
 * quyền" uỷ nhiệm được thì một vai trò bất kỳ có thể tự nâng quyền cho chính mình. Đây là chỗ
 * DUY NHẤT còn dùng {@code hasRole} sau đợt thay đổi này.
 */
@RestController
@RequestMapping("/api/settings/roles")
@PreAuthorize("hasRole('ADMIN')")
public class RolePermissionController {

    private final RolePermissionService svc;
    private final AuditService audit;

    public RolePermissionController(RolePermissionService svc, AuditService audit) {
        this.svc = svc;
        this.audit = audit;
    }

    @GetMapping
    public ApiEnvelope<RoleMatrixDto> matrix() {
        return ApiEnvelope.ok(svc.matrix());
    }

    @PutMapping("/{roleCode}/permissions")
    public ApiEnvelope<RoleWithPermissionsDto> update(
            @PathVariable String roleCode,
            @Valid @RequestBody UpdateRolePermissionsRequest body,
            @AuthenticationPrincipal JwtClaims claims,
            HttpServletRequest http) {
        RoleWithPermissionsDto saved = svc.update(roleCode, body.codes());
        audit.record("ROLE_PERMISSIONS_UPDATE", claims.userId(),
                     http.getRemoteAddr(), http.getHeader("User-Agent"));
        return ApiEnvelope.ok(saved);
    }
}

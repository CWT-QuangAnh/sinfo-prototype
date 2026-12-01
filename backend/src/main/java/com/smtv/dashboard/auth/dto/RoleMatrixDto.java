package com.smtv.dashboard.auth.dto;

import java.util.List;

/** Payload của màn "Vai trò & quyền": catalog (thứ tự hiển thị) + ma trận của cả 4 vai trò. */
public record RoleMatrixDto(List<PermissionDto> permissions, List<RoleWithPermissionsDto> roles) {}

package com.smtv.dashboard.auth.dto;

import java.util.List;

/** Một vai trò + tập quyền của nó. {@code locked=true} với ADMIN: UI hiển thị tick mờ, không sửa. */
public record RoleWithPermissionsDto(String code, String nameVi, String nameJa,
                                     boolean locked, List<String> permissions) {}

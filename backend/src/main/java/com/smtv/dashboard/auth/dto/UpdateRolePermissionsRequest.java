package com.smtv.dashboard.auth.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;

/** Thay THẾ toàn bộ tập quyền của một vai trò. Danh sách rỗng = gỡ hết quyền (hợp lệ). */
public record UpdateRolePermissionsRequest(@NotNull List<String> codes) {}

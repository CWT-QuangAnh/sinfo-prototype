package com.smtv.dashboard.auth.dto;

import java.util.List;

/** Hồ sơ người dùng cho client. {@code permissions} là tập mã quyền của vai trò — frontend gate
 *  UI bằng nó; ranh giới thật vẫn là {@code @PreAuthorize} ở backend. */
public record UserProfile(
    Long id, String username, String fullName, String email,
    String role, String locale, List<String> permissions
) {}

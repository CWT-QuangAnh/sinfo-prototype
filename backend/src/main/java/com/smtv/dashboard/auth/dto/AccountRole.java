package com.smtv.dashboard.auth.dto;

/** Bốn vai trò của hệ thống, khớp 1-1 với cột {@code code} của bảng {@code roles} (V1).
 *  Quyền cụ thể của mỗi vai trò nằm ở {@code role_permissions} và sửa được từ màn Cài đặt. */
public enum AccountRole {
    ADMIN,
    QC_MANAGER,
    OPERATOR,
    VIEWER
}

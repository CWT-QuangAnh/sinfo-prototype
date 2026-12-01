-- =====================================================
-- V82: Ẩn/hiện số NG của IPQC (wall + màn danh sách /ipqc)
-- =====================================================

-- show_ng = FALSE: wall và màn danh sách không hiện NG — số NG được cộng vào OK, chip NG hiện
-- thành OK, bộ lọc Đánh giá bỏ lựa chọn NG. Chỉ là hiển thị: verdict trong ipqc_lots, phiếu chi
-- tiết, SPC, export Excel và mail NG không đổi. Mặc định TRUE = giữ nguyên hành vi trước V82.
CREATE TABLE ipqc_display_setting (
    id         SMALLINT    PRIMARY KEY DEFAULT 1,
    show_ng    BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ,
    updated_by BIGINT,
    version    INT         NOT NULL DEFAULT 0,
    CONSTRAINT ck_ipqc_display_singleton CHECK (id = 1)
);
INSERT INTO ipqc_display_setting (id) VALUES (1);

-- Quyền sửa. ADMIN được cấp trọn catalog ngầm định nên cố ý không có dòng nào ở đây.
INSERT INTO permissions (code, name_vi, name_ja, group_code, sort_order) VALUES
  ('settings.ipqc.edit', 'Sửa hiển thị IPQC', 'IPQC表示の編集', 'settings', 120);

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'QC_MANAGER'
  AND p.code = 'settings.ipqc.edit';

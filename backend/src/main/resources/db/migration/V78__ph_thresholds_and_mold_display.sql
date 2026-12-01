-- =====================================================
-- V78: Ngưỡng PH theo từng hệ + ưu tiên hiển thị ô Tuổi thọ khuôn
-- =====================================================

-- (1) Ngưỡng PH. Trước V78 giá trị 5-9 nằm ở HAI nơi rời nhau: chuỗi i18n trên wall và property
--     smtv.ph.min/max, nên có thể lệch nhau. Bảng này là nguồn sự thật duy nhất, sửa được từ màn
--     Cài đặt, và tách riêng hai hệ STP / WWTP.
CREATE TABLE ph_threshold (
    id         SMALLINT     PRIMARY KEY DEFAULT 1,
    stp_min    NUMERIC(4,2) NOT NULL DEFAULT 5.00,
    stp_max    NUMERIC(4,2) NOT NULL DEFAULT 9.00,
    wwtp_min   NUMERIC(4,2) NOT NULL DEFAULT 5.00,
    wwtp_max   NUMERIC(4,2) NOT NULL DEFAULT 9.00,
    updated_at TIMESTAMPTZ,
    updated_by BIGINT,
    version    INT          NOT NULL DEFAULT 0,
    CONSTRAINT ck_ph_threshold_singleton  CHECK (id = 1),
    CONSTRAINT ck_ph_threshold_stp_range  CHECK (stp_min  <= stp_max),
    CONSTRAINT ck_ph_threshold_wwtp_range CHECK (wwtp_min <= wwtp_max)
);
INSERT INTO ph_threshold (id) VALUES (1);

-- (2) Hiển thị của ô Tuổi thọ khuôn trên wall.
--     tile_priority: 'WARN' = khuôn cảnh báo lên đầu (mặc định, giữ nguyên hành vi trước V78),
--                    'OK'   = khuôn OK lên đầu.
--     show_expired_card: ẩn/hiện ô đếm "Hết hạn" trong 3 ô KPI. Chỉ ảnh hưởng ô đếm — bảng khuôn
--     bên dưới vẫn liệt kê khuôn HẾT, để wall không bao giờ giấu mất một khuôn đã quá tuổi thọ.
CREATE TABLE mold_display_setting (
    id                SMALLINT   PRIMARY KEY DEFAULT 1,
    tile_priority     VARCHAR(8) NOT NULL DEFAULT 'WARN',
    show_expired_card BOOLEAN    NOT NULL DEFAULT TRUE,
    updated_at        TIMESTAMPTZ,
    updated_by        BIGINT,
    version           INT        NOT NULL DEFAULT 0,
    CONSTRAINT ck_mold_display_singleton CHECK (id = 1),
    CONSTRAINT ck_mold_display_priority  CHECK (tile_priority IN ('WARN', 'OK'))
);
INSERT INTO mold_display_setting (id) VALUES (1);

-- (3) Quyền sửa. ADMIN được cấp trọn catalog ngầm định nên cố ý không có dòng nào ở đây.
INSERT INTO permissions (code, name_vi, name_ja, group_code, sort_order) VALUES
  ('settings.ph.edit',   'Sửa ngưỡng PH',               'PHしきい値の編集',    'settings', 100),
  ('settings.mold.edit', 'Sửa hiển thị tuổi thọ khuôn', '金型寿命表示の編集',  'settings', 110);

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'QC_MANAGER'
  AND p.code IN ('settings.ph.edit', 'settings.mold.edit');

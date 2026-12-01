-- =====================================================
-- V73: Phân quyền theo vai trò (catalog + ma trận)
-- =====================================================

-- Catalog do migration sở hữu: thêm quyền mới = thêm migration, KHÔNG CRUD từ UI.
CREATE TABLE permissions (
  code        VARCHAR(60)  PRIMARY KEY,
  name_vi     VARCHAR(100) NOT NULL,
  name_ja     VARCHAR(100) NOT NULL,
  group_code  VARCHAR(30)  NOT NULL,
  sort_order  INT          NOT NULL
);

INSERT INTO permissions (code, name_vi, name_ja, group_code, sort_order) VALUES
  ('doisach.upload',          'Tải lên đối sách',   '対策書のアップロード',  'doisach',   10),
  ('doisach.download',        'Tải về đối sách',    '対策書のダウンロード',  'doisach',   20),
  ('doisach.delete',          'Xoá đối sách',       '対策書の削除',         'doisach',   30),
  ('note.edit',               'Nhập & sửa ghi chú', '備考の入力・編集',      'note',      40),
  ('settings.targets.edit',   'Sửa mục tiêu QC',    'QC目標の編集',         'settings',  50),
  ('settings.alerts.edit',    'Sửa cảnh báo NG',    'NGアラートの編集',      'settings',  60),
  ('settings.dkmt.edit',      'Sửa ngưỡng ĐKMT',    '環境条件しきい値の編集', 'settings',  70),
  ('settings.master.edit',    'Sửa dữ liệu hệ thống', 'システムデータの編集', 'settings',  80),
  ('settings.account.manage', 'Quản lý tài khoản',  'アカウント管理',        'settings',  90);

CREATE TABLE role_permissions (
  role_id          BIGINT      NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_code  VARCHAR(60) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_code)
);

-- ADMIN cố ý KHÔNG có dòng nào: PermissionResolver cấp trọn catalog ngầm định, nên không
-- thao tác nào trên bảng này khoá được admin ra khỏi hệ thống.
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r
CROSS JOIN permissions p
WHERE (r.code = 'QC_MANAGER' AND p.code IN (
         'doisach.upload', 'doisach.download', 'doisach.delete', 'note.edit',
         'settings.targets.edit', 'settings.alerts.edit', 'settings.dkmt.edit'))
   OR (r.code = 'OPERATOR' AND p.code IN (
         'doisach.upload', 'doisach.download', 'note.edit'))
   OR (r.code = 'VIEWER' AND p.code IN (
         'doisach.download'));

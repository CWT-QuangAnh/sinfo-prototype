-- Seed "Mã IPQC" (Setting IPQC) cho máy mài (GRIND).
--
-- ĐIỀU KIỆN: chạy SAU KHI đã deploy migration thêm 'GRIND' vào ck_ipqc_code_registry_machine,
-- nếu không câu INSERT sẽ lỗi CHECK constraint.
-- Chạy lại nhiều lần an toàn: mã nào đã ACTIVE cho GRIND thì bỏ qua (so khớp như ingest:
-- bỏ khoảng trắng đầu/cuối, không phân biệt hoa thường, bỏ dấu '-').
-- Sau khi chạy: re-ingest thư mục máy mài để các lot đã bị chặn được nạp vào.
--
-- Nguồn: ô "Mã :" / "Tên sản phẩm:" của phiếu máy mài rev A1 tháng 11/2026.
-- model để NULL → dùng "Tên sản phẩm" đọc từ phiếu.
--
-- psql "$SPRING_DATASOURCE_URL" -f scripts/sql/seed-ipqc-grind-codes.sql

BEGIN;

INSERT INTO ipqc_code_registry (code, name, model, machine, status)
SELECT v.code, v.name, NULL, 'GRIND', 'ACTIVE'
FROM (VALUES
    ('H11A15000012', 'ROTOR 50T2-001H'),
    ('H11A18000008', 'ROTOR 15TL-001H'),
    ('H11A18000009', 'ARMATURE 15T-001H'),
    ('H11A20000001', 'ROTOR 35T-001H'),
    ('H11A20000002', 'ARMATURE 35T-001H'),
    ('H13A15000013', 'ARMATURE 50T-002H'),
    ('H15A26000002', 'ARMATURE 15A-001H'),
    ('H17A30000001', 'ROTOR 35A-001H'),
    ('H18A26000009', 'ROTOR 15A-001H'),
    ('H18A30000005', 'ARMATURE 35A-001H'),
    ('H21A32000001', 'ARMATURE 35T(R)'),        -- tên file ghi "H21A32000001AA", ô Mã ghi "H21A32000001"
    ('H23A18000010', 'ARMATURE 15T-001')        -- chỉ xuất hiện 1 lần (4.11) — xác nhận lại mã này
) AS v(code, name)
WHERE NOT EXISTS (
    SELECT 1 FROM ipqc_code_registry r
    WHERE r.machine = 'GRIND'
      AND r.status  = 'ACTIVE'
      AND REPLACE(LOWER(TRIM(r.code)), '-', '') = REPLACE(LOWER(TRIM(v.code)), '-', '')
);

SELECT code, name, status FROM ipqc_code_registry WHERE machine = 'GRIND' ORDER BY code;

COMMIT;

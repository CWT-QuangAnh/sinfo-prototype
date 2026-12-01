-- V76__plan_day_notes_per_vertical.sql
-- Ghi chú của một ngày kế hoạch tách riêng cho IQC và OQC: hai vertical đọc hai bảng khác nhau, trễ vì
-- hai lý do khác nhau, nên một ô ghi chú dùng chung buộc người nhập phải viết lẫn hai chuyện vào một ô.
-- Khoá cũ là ngày; khoá mới là (ngày, vertical).
--
-- Ghi chú đã nhập trước đây thuộc về OQC (cột "Ghi chú" cũ nằm ở lane OQC ngoài cùng bên phải) — đó là
-- lý do DEFAULT 'OQC' khi thêm cột, và default bị gỡ ngay sau đó để mọi dòng mới phải nói rõ vertical.
ALTER TABLE plan_day_notes ADD COLUMN vertical VARCHAR(8) NOT NULL DEFAULT 'OQC';
ALTER TABLE plan_day_notes ALTER COLUMN vertical DROP DEFAULT;

ALTER TABLE plan_day_notes DROP CONSTRAINT plan_day_notes_pkey;
ALTER TABLE plan_day_notes ADD PRIMARY KEY (day, vertical);

ALTER TABLE plan_day_notes
    ADD CONSTRAINT ck_plan_day_notes_vertical CHECK (vertical IN ('IQC', 'OQC'));

-- Phán định "Ngưng tụ" cấp nhà máy do KIZA gửi qua MQTT (khối "Factory" trong payload).
--
-- Dùng BẢNG khoá theo factory_key thay vì một cột toàn cục: hôm nay KIZA gửi đúng một khoá
-- "Factory", nhưng nếu sau này tách NM1/NM2 thì chỉ thêm dòng, không phải đổi schema.
--
-- verdict lưu NGUYÊN VĂN chuỗi KIZA gửi ("OK"); quy đổi OK/NG làm ở tầng đọc. Ép sẵn thành
-- boolean sẽ mất thông tin khi KIZA gửi một giá trị ngoài dự kiến.
--
-- updated_at dùng TIMESTAMPTZ cho khớp phần còn lại của schema ĐKMT (V37, V48). verdict rộng
-- VARCHAR(200): một chuỗi KIZA gửi dài hơn dự kiến sẽ ném DataIntegrityViolationException và
-- rollback CẢ tin, kể cả 8 số đo còn lại vốn hợp lệ.
CREATE TABLE dkmt_condensation (
    factory_key VARCHAR(50)  PRIMARY KEY,
    verdict     VARCHAR(200) NOT NULL,
    updated_at  TIMESTAMPTZ  NOT NULL
);

-- Khoá khớp tin MQTT với khu vực. TÁCH RIÊNG khỏi sensor_code: sensor_code là danh tính thiết bị
-- Kiza (HTTP) do DkmtDeviceProvisioner sở hữu — provisioner chạy MỌI lần khởi động, chèn lại theo
-- deviceId rồi XOÁ mọi dòng có sensor_code lạ (kéo theo dkmt_area_threshold vì ON DELETE CASCADE).
-- Ghi đè sensor_code bằng khoá payload vì vậy sẽ bị hoàn tác kèm mất ngưỡng admin đã nhập.
ALTER TABLE dkmt_area ADD COLUMN mqtt_key VARCHAR(100);
ALTER TABLE dkmt_area ADD CONSTRAINT uk_dkmt_area_mqtt_key UNIQUE (mqtt_key);

-- Backfill cho DB đang có dữ liệu. Khớp theo `code` — khoá nghiệp vụ ổn định, đã có sẵn trong
-- application-prod.yml — CHỨ KHÔNG theo display_order: display_order không đảm bảo duy nhất
-- (V37 mặc định 0), trùng nhau sẽ vi phạm unique và làm Flyway fail => sập cả dashboard.
-- DB rỗng (deploy wipe-and-reinit) thì 0 dòng bị ảnh hưởng và provisioner sẽ tự điền mqtt_key.
UPDATE dkmt_area a
SET mqtt_key = v.payload_key
FROM (VALUES
    ('NM1-T1-PBM', 'sensor 1'),   ('NM1-T1-BQ',  'sensor 2'),
    ('NM1-T2-LR',  'sensor 3-1'), ('NM1-T2-DG',  'sensor 3-2'),
    ('NM1-T2-HL1', 'sensor 4-1'), ('NM1-T2-HL2', 'sensor 4-2'),
    ('NM2-T2-LR',  'sensor 5-1'), ('NM2-T2-DG',  'sensor 5-2')
) AS v(code, payload_key)
WHERE a.code = v.code;

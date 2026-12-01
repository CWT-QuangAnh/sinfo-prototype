-- "Phân biệt" inspection-severity classification (row-5 checkbox: Bình thường / Thắt chặt /
-- Nới lỏng / Dữ liệu thử nghiệm / Khác), surfaced on the phiếu-đo header. Null when none is ticked.
ALTER TABLE iqc_lots ADD COLUMN distinction VARCHAR(40);

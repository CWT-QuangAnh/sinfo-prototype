-- Phiếu-đo parity (G1): persist the inspector-authored "Hiện Tượng / Mã lỗi" defect-summary table
-- (VN rows 8–14) so the Log tab renders the AUTHORITATIVE defect log instead of re-deriving it from
-- per-sample isOk — the two disagree when the sheet's cached verdict formulas are #NAME? broken
-- (the fuji sheet records 4 defects yet shows Tổng NG=0 / all "○"). Report-level summary attached
-- per lot; replaced wholesale on re-ingest (delete-by-lot then insert), like iqc_dimension_results.
CREATE TABLE iqc_defects (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  iqc_lot_id    BIGINT NOT NULL REFERENCES iqc_lots(id) ON DELETE CASCADE,
  ordinal       INTEGER NOT NULL,            -- row order within the table (stable sort key)
  position      VARCHAR(20),                 -- Vị Trí Bản Vẽ (drawing position)
  spec_raw      VARCHAR(60),                 -- Kích Thước, e.g. "2.73 ±0.03"
  phenomenon    VARCHAR(500),                -- Hiện Tượng (often blank)
  code          INTEGER,                     -- Mã lỗi: 201 (sát △) / 202 (vượt ✕)
  scope         VARCHAR(60),                 -- Phạm vi (often blank)
  defect_count  INTEGER,                     -- Số vụ
  imported_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_iqc_defects_lot ON iqc_defects (iqc_lot_id);

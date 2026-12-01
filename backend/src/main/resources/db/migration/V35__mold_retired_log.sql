-- V35__mold_retired_log.sql — Block 7 retired archive (sheet 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG' of
-- 'THEO DÕI TUỔI THỌ KHUÔN…xlsx'). Append-only LOG mirroring the archive sheet: one row per retired
-- mold PAIR (TOP+BOTTOM merged), full-refreshed each ingest (delete-all + reinsert). DELIBERATELY has
-- NO natural key / UNIQUE — the SAME (drawing_code, asset_no) is legitimately retired multiple times
-- (e.g. H11A18000008/PR-032 ×4). Active molds live in mold_lifespans; this table is read-only history.
CREATE TABLE mold_retired_log (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    stt               INT,
    supplier_name     VARCHAR(150),
    drawing_code      VARCHAR(100) NOT NULL,
    drawing_code_alt  VARCHAR(100),
    design_change     VARCHAR(50),
    part_name         VARCHAR(255),
    model             VARCHAR(150),
    part_type         VARCHAR(50),
    asset_no          VARCHAR(100),
    cav_count         INT,
    rand_cav_text     VARCHAR(100),
    shots_cap         BIGINT,
    pcs_cap           BIGINT,
    received_pcs      BIGINT,
    usage_ratio       NUMERIC(6,4),
    status_text       VARCHAR(150),
    status            VARCHAR(20),           -- derived (OK|WARN|EXPIRED|UNTRACKED); for DTO/chip reuse
    source_file_path  VARCHAR(500),
    source_row_index  INT,                   -- 0-based POI index of the TOP row (traceability)
    etl_run_id        BIGINT,
    imported_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_mold_retired_drawing  ON mold_retired_log (drawing_code);
CREATE INDEX ix_mold_retired_supplier ON mold_retired_log (supplier_name);

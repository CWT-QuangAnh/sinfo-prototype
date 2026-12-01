-- V21__mold_tables.sql — Block 7 "Tuổi thọ khuôn" (sheet 'UPDATE MOLD' of
-- 'THEO DÕI TUỔI THỌ KHUÔN Y2023~UPDATE.xlsx'). Per-source store: RAW text + numerics, NO master FKs
-- (mirrors customer_complaints / oqc_arrivals). One row per MOLD PAIR (TOP+BOTTOM merged) — NOT unioned
-- across drawing codes (multi-mold-per-drawing is real; asset_no disambiguates). Idempotent via
-- natural_key 'MOLD#<drawingCode>#<assetNo-or-rowIndex>' (row-keyed upsert, hash skip). NOT partitioned
-- (110 rows). Status derived SERVER-SIDE in the parser: ratio=O/K; OK <=60%, WARN >60%, EXPIRED >=100%;
-- K in {0,null} (film/shim, #DIV/0!) -> UNTRACKED (excluded from wall/KPI buckets, honest-data decision).
CREATE TABLE mold_lifespans (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    stt               INT,                       -- 'STT' (A; not unique, gaps; informational)
    supplier_name     VARCHAR(150),              -- 'NCC' (B; may encode transfers 'VTS=> XIESHENG')
    drawing_code      VARCHAR(100) NOT NULL,     -- 'Mã bản vẽ' (C top; natural-key component)
    drawing_code_alt  VARCHAR(100),              -- bottom-row C variant (nullable; e.g. H07A15000002)
    design_change     VARCHAR(50),               -- 'Số TK' (D)
    part_name         VARCHAR(255),              -- 'Tên Linh kiện' (E)
    model             VARCHAR(150),              -- 'MODEL' (F; multi possible)
    part_type         VARCHAR(50),               -- 'LOẠI LINH KIỆN' (G; press/plastic/film)
    asset_no          VARCHAR(100),              -- 'Số tài sản' (H; disambiguates multi-mold-per-drawing)
    cav_count         INT,                       -- 'Số Cav' int (I top or bottom — swap-tolerant; nullable)
    rand_cav_text     VARCHAR(100),              -- rand-CAV string (I bottom or top; nullable)
    shots_cap         BIGINT,                    -- 'SHOTS' (J; nullable; 0 on film/shim)
    pcs_cap           BIGINT,                    -- 'PCS' lifespan (K=J*I; nullable; 0 on film/shim)
    received_pcs      BIGINT,                    -- 'Tổng số pcs đã nhận' (O top; nullable)
    usage_ratio       NUMERIC(6,4),              -- recomputed O/K; NULL when K in {0,null} (untracked)
    status_text       VARCHAR(150),              -- 'Tình trạng' (L raw, trailing spaces preserved)
    status            VARCHAR(20) NOT NULL,      -- derived: OK | WARN | EXPIRED | UNTRACKED
    source_file_path  VARCHAR(500),
    natural_key       VARCHAR(250) NOT NULL,     -- MOLD#<drawingCode>#<assetNo-or-rowIndex>
    source_row_hash   VARCHAR(64)  NOT NULL,
    etl_run_id        BIGINT,
    imported_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ,
    version           INT NOT NULL DEFAULT 0,
    CONSTRAINT uk_mold_lifespans UNIQUE (natural_key),
    CONSTRAINT ck_mold_lifespans_status
        CHECK (status IN ('OK','WARN','EXPIRED','UNTRACKED'))
);
CREATE INDEX ix_mold_status   ON mold_lifespans (status);
CREATE INDEX ix_mold_supplier ON mold_lifespans (supplier_name);

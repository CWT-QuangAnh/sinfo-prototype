-- V20__claim_tables.sql — Block 1 "Khiếu nại khách hàng" (sheet 'Khiếu nại khách hàng' of
-- 'Thông tin khách hàng và NCC.xlsx') + KPI targets (sheet 'Mục tiêu', incl. BTCL/TTCL for B-BTCL).
-- Per-source store: RAW text columns, NO master FKs (mirrors oqc_arrivals; nothing joins yet).
-- Idempotent via natural_key 'CLAIM#<stt>' (row-keyed upsert, hash skip). NOT partitioned (<5k rows).
-- Canonical category enum decided 2026-06-11 (supersedes ERD 'TTCL'/'COOPERATION' draft — K1-3 open):
--   sheet HẠNG MỤC: CLAIM | THÔNG TIN CHẤT LƯỢNG → QUALITY_INFO | HỢP TÁC ĐIỀU TRA → COOPERATION.
CREATE TABLE customer_complaints (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    stt                INT,                      -- 'STT' (sheet row sequence; natural-key component)
    category           VARCHAR(20) NOT NULL,     -- 'HẠNG MỤC' (canonical enum)
    product_code       VARCHAR(100),             -- 'MÃ SẢN PHẨM' (may contain inner space)
    customer_part_code VARCHAR(100),             -- 'MÃ KHÁCH HÀNG' (2 formats, stored raw)
    defect_name        VARCHAR(255),             -- 'TÊN LỖI'
    customer_name      VARCHAR(100),             -- 'KHÁCH HÀNG' raw ('SIX' outside master → keep, WARN)
    occurred_date      DATE,                     -- 'NGÀY PHÁT SINH' (yyyymmdd INT in source — sniffed)
    lot_no             VARCHAR(100),             -- 'LOTNO' raw text
    defect_rate_text   VARCHAR(50),              -- 'TỶ LỆ PHÁT SINH' raw, e.g. '2/6,300'
    defect_rate_num    BIGINT,                   -- parsed numerator (2)
    defect_rate_den    BIGINT,                   -- parsed denominator commas stripped (6300)
    occurrence_count   INT NOT NULL,             -- 'SỐ LẦN PHÁT SINH' — the record gate + KPI count
    total_month        INT,                      -- 'TỔNG ... CỦA THÁNG' (per-row literal)
    total_year         INT,                      -- 'TỔNG ... CỦA NĂM'  (per-row literal)
    source_file_path   VARCHAR(500),
    natural_key        VARCHAR(100) NOT NULL,    -- CLAIM#<stt> (or CLAIM#R<rowIndex> when stt blank)
    source_row_hash    VARCHAR(64)  NOT NULL,
    etl_run_id         BIGINT,
    imported_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ,
    version            INT NOT NULL DEFAULT 0,
    CONSTRAINT uk_customer_complaints UNIQUE (natural_key),
    CONSTRAINT ck_customer_complaints_category
        CHECK (category IN ('CLAIM','QUALITY_INFO','COOPERATION'))
);
CREATE INDEX ix_complaints_occurred     ON customer_complaints (occurred_date);
CREATE INDEX ix_complaints_cat_occurred ON customer_complaints (category, occurred_date);

-- KPI targets from sheet 'Mục tiêu' (both mini-tables; BTCL/TTCL stored now, consumed by B-BTCL).
CREATE TABLE quality_kpi_targets (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    metric_code      VARCHAR(30) NOT NULL,
    target_text      VARCHAR(50),                -- raw, e.g. '< 0 vụ' (NULL when the cell is blank)
    target_value     NUMERIC(10,3),              -- first number in the text (0 / 2 / 0.5), NULL if blank
    source_file_path VARCHAR(500),
    imported_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ,
    version          INT NOT NULL DEFAULT 0,
    CONSTRAINT uk_quality_kpi_targets UNIQUE (metric_code),
    CONSTRAINT ck_quality_kpi_metric
        CHECK (metric_code IN ('CLAIM','QUALITY_INFO','COOPERATION','BTCL','TTCL'))
);

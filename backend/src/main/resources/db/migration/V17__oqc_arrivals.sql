-- V17__oqc_arrivals.sql — OQC production-plan lines (File 1, "Kế hoạch sản xuất").
-- One row per plan line that has a Pro.date. Powers the wall summary plannedCount/waitingCount.
-- Separate store: NO FK to oqc_lots/components/customers (raw codes only), NOT partitioned
-- (small, queried by pro_date B-tree range). Idempotent via natural_key (path-independent upsert).
CREATE TABLE oqc_arrivals (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    line_code         VARCHAR(100) NOT NULL,   -- sheet name, trimmed (e.g. "CLUTCH Line 5.")
    pro_plan_no       VARCHAR(50),             -- "Pro. Plan No." (often blank)
    drawing_no        VARCHAR(100),            -- "DRAWING No."
    ver               VARCHAR(20),             -- "Ver."
    model             VARCHAR(100),            -- "Model"
    customer_part_no  VARCHAR(100),            -- "Customer's part number"
    customer_code     VARCHAR(50),             -- "Customer code" (raw, not resolved)
    delivery_date     DATE,                    -- "Delivery date"
    pro_date          DATE NOT NULL,           -- "Pro.date" — KPI date; only dated rows are ingested
    pro_qty           BIGINT,                  -- "Pro. Q.ty"
    source_file_path  VARCHAR(500),
    natural_key       VARCHAR(300) NOT NULL,   -- OQC_PLAN#line_code#pro_date#rowIndexInSheet
    source_row_hash   VARCHAR(64)  NOT NULL,
    etl_run_id        BIGINT,
    imported_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ,
    version           INT NOT NULL DEFAULT 0,
    CONSTRAINT uk_oqc_arrivals UNIQUE (natural_key)
);
CREATE INDEX ix_oqc_arrivals_pro_date  ON oqc_arrivals (pro_date);
CREATE INDEX ix_oqc_arrivals_line_pro  ON oqc_arrivals (line_code, pro_date);

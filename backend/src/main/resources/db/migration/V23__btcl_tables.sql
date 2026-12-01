-- V23: BTCL/TTCL incident log (Block 2). One row = one defect incident from the BTCL sheet.
CREATE TABLE btcl_incident (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    type              VARCHAR(4)  NOT NULL,           -- BTCL | TTCL (which stacked table)
    stt               INT,
    part_code         VARCHAR(100),
    part_name         VARCHAR(255),
    defect_name       VARCHAR(255),
    supplier_name     VARCHAR(100),
    defect_category   VARCHAR(20),                    -- LINH_KIEN | THIET_KE | SAN_XUAT | NULL (unmapped)
    occurred_on       DATE,
    lot_no_raw        TEXT,
    rate_text         VARCHAR(100),
    evaluation        VARCHAR(255),
    origin            VARCHAR(100),
    occurrence_count  INT,
    month_total       INT,
    year_total        INT,
    source_file_path  VARCHAR(500),
    natural_key       VARCHAR(100) NOT NULL,
    source_row_hash   VARCHAR(64)  NOT NULL,
    etl_run_id        BIGINT,
    imported_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ,
    version           INT NOT NULL DEFAULT 0,
    CONSTRAINT uk_btcl_incident UNIQUE (natural_key),
    CONSTRAINT ck_btcl_type CHECK (type IN ('BTCL','TTCL')),
    CONSTRAINT ck_btcl_category
        CHECK (defect_category IS NULL OR defect_category IN ('LINH_KIEN','THIET_KE','SAN_XUAT'))
);
CREATE INDEX ix_btcl_type_occurred ON btcl_incident (type, occurred_on DESC);
CREATE INDEX ix_btcl_category      ON btcl_incident (defect_category);

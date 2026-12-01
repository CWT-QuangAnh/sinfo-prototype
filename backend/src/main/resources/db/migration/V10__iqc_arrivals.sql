-- V10: IQC arrival schedule ("Lịch hàng về") — one row per arriving lot line.
-- Separate from iqc_lots (which is now measured-reports-only, keyed by report_no).
-- Soft link to measurements: iqc_arrivals.id_no = iqc_lots.report_no (nullable).
CREATE TABLE iqc_arrivals (
    id                  BIGSERIAL PRIMARY KEY,
    source_month        VARCHAR(7)  NOT NULL,   -- "2026-05" from sheet name "05.2026"
    stt                 INT         NOT NULL,
    ax_number           VARCHAR(60),
    order_no            VARCHAR(60),
    drawing_code        VARCHAR(60),
    drawing_rev         VARCHAR(20),
    description         VARCHAR(255),
    supplier_name       VARCHAR(255),
    supplier_id         BIGINT,
    component_id        BIGINT,
    issued_date         DATE,
    delivery_date       DATE,
    plan_receive_date   DATE,
    actual_receive_date DATE,
    required_date       DATE,
    qty_plan            INT,
    qty_actual          INT,
    qc_confirm          VARCHAR(60),
    quality             VARCHAR(4),             -- 'OK' | 'NG' | NULL
    inspection_level    VARCHAR(20),
    id_no               VARCHAR(60),            -- ID NO → link key (nullable)
    data_export         VARCHAR(255),
    note                VARCHAR(500),
    source_file_path    VARCHAR(500),
    source_row_hash     VARCHAR(64) NOT NULL,
    etl_run_id          BIGINT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    version             BIGINT      NOT NULL DEFAULT 0,
    CONSTRAINT uq_iqc_arrivals_month_stt UNIQUE (source_month, stt)
);
CREATE INDEX ix_iqc_arrivals_month   ON iqc_arrivals (source_month);
CREATE INDEX ix_iqc_arrivals_id_no   ON iqc_arrivals (id_no);
CREATE INDEX ix_iqc_arrivals_actual  ON iqc_arrivals (actual_receive_date);

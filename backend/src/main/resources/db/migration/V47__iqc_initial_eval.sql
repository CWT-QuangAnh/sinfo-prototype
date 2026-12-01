-- IQC "Dữ liệu đánh giá ban đầu" (新規部品検査成績書): one report per (supplier, component).
CREATE TABLE iqc_initial_eval (
    id                 BIGSERIAL PRIMARY KEY,
    supplier_id        BIGINT REFERENCES suppliers(id),
    component_id       BIGINT REFERENCES components(id),
    supplier_name      VARCHAR(255) NOT NULL,
    drawing_no         VARCHAR(255) NOT NULL,
    part_name          VARCHAR(255),
    rev                VARCHAR(64),
    inspection_date    DATE,
    overall_verdict    VARCHAR(16),
    classification     TEXT,
    production_method  TEXT,
    measure_temp       VARCHAR(64),
    inspector          VARCHAR(128),
    approver           VARCHAR(128),
    source_file        TEXT,
    ingested_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uk_iqc_initial_eval_natural UNIQUE (supplier_name, drawing_no)
);

CREATE TABLE iqc_initial_eval_item (
    id            BIGSERIAL PRIMARY KEY,
    eval_id       BIGINT NOT NULL REFERENCES iqc_initial_eval(id) ON DELETE CASCADE,
    no            INTEGER,
    spec_nominal  VARCHAR(64),
    tolerance_raw VARCHAR(64),
    tool          VARCHAR(64),
    spec_upper    VARCHAR(64),
    spec_lower    VARCHAR(64),
    limit_upper   VARCHAR(64),
    limit_lower   VARCHAR(64),
    ordinal       INTEGER NOT NULL
);
CREATE INDEX ix_iqc_initial_eval_item_eval ON iqc_initial_eval_item(eval_id);

CREATE TABLE iqc_initial_eval_cavity (
    id             BIGSERIAL PRIMARY KEY,
    item_id        BIGINT NOT NULL REFERENCES iqc_initial_eval_item(id) ON DELETE CASCADE,
    cavity_label   VARCHAR(32),
    cavity_no      INTEGER,
    samples        NUMERIC[] ,
    verdict_symbol VARCHAR(8),
    ordinal        INTEGER NOT NULL
);
CREATE INDEX ix_iqc_initial_eval_cavity_item ON iqc_initial_eval_cavity(item_id);

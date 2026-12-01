-- V22: IPQC read-model (detail page) + monthly machine plan (wall tile)
-- Note: ipqc_machine_plan.machine intentionally also allows 'GRIND' (a planned
-- machine present in the monthly plan workbook but not a detail-page machine),
-- so its CHECK list is wider than ipqc_lots.machine by design.
CREATE TABLE ipqc_lots (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    machine          VARCHAR(8)  NOT NULL,
    sku              VARCHAR(60) NOT NULL,
    model            VARCHAR(60),
    inspection_date  DATE        NOT NULL,
    shift            VARCHAR(16),
    operator         VARCHAR(60),
    verdict          VARCHAR(4)  NOT NULL DEFAULT 'OK',
    form_code        VARCHAR(40),
    machine_no       VARCHAR(16),
    confirmed_by     VARCHAR(60),
    source_file_path VARCHAR(500),
    source_row_hash  VARCHAR(64),
    imported_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    etl_run_id       BIGINT,
    CONSTRAINT ck_ipqc_lots_verdict CHECK (verdict IN ('OK','NG')),
    CONSTRAINT ck_ipqc_lots_machine CHECK (machine IN ('JAM','COIL','WELD','PIN','ASSY','TAPE'))
);
CREATE INDEX ix_ipqc_lots_machine_date ON ipqc_lots (machine, inspection_date DESC);

CREATE TABLE ipqc_inspection_items (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lot_id     BIGINT NOT NULL REFERENCES ipqc_lots(id) ON DELETE CASCADE,
    ordinal    INT    NOT NULL,
    stt        VARCHAR(8),
    name       VARCHAR(200) NOT NULL,
    item_type  VARCHAR(8)   NOT NULL,
    std_text   VARCHAR(200),
    tool       VARCHAR(120),
    unit       VARCHAR(16),
    nominal    NUMERIC(12,4),
    lsl        NUMERIC(12,4),
    usl        NUMERIC(12,4),
    verdict    VARCHAR(4),
    CONSTRAINT ck_ipqc_item_type CHECK (item_type IN ('check','dim'))
);
CREATE INDEX ix_ipqc_items_lot ON ipqc_inspection_items (lot_id, ordinal);

CREATE TABLE ipqc_measurements (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    item_id       BIGINT NOT NULL REFERENCES ipqc_inspection_items(id) ON DELETE CASCADE,
    reading_index INT    NOT NULL,
    value         NUMERIC(12,4) NOT NULL,
    CONSTRAINT uq_ipqc_meas UNIQUE (item_id, reading_index)
);

CREATE TABLE ipqc_machine_plan (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_month       VARCHAR(7) NOT NULL,
    machine          VARCHAR(8) NOT NULL,
    planned_count    INT NOT NULL DEFAULT 0,
    actual_count     INT NOT NULL DEFAULT 0,
    source_file_path VARCHAR(500),
    imported_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ipqc_plan UNIQUE (plan_month, machine),
    CONSTRAINT ck_ipqc_plan_machine CHECK (machine IN ('JAM','COIL','WELD','PIN','ASSY','TAPE','GRIND'))
);

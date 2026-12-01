-- V16__oqc_tables.sql — per-source OQC (shipping-inspection) tables. Mirrors the IQC V7 pattern.
-- D-OQC-1: per-dimension verdict stored verbatim (OK/NG/WARN) in oqc_dimension_results; oqc_lots
-- carries warn_count (△ "Cảnh báo sát NG" is a first-class KPI). oqc_measurements stores raw values
-- only (numeric value XOR text value_text). One file = one lot (no CAV/LOTNO mode); cavity_no is
-- always 0 (OQC has no cavity).

CREATE TABLE oqc_lots (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lot_no              VARCHAR(50) NOT NULL,
  component_id        BIGINT NOT NULL REFERENCES components(id),
  customer_id         BIGINT REFERENCES customers(id),       -- best-effort from AL2; null when unmatched
  line_id             BIGINT,                                -- File 1 (production plan) — out of scope; stays null
  production_date     DATE NOT NULL,                         -- derived from lot_no (yyMMdd)
  ship_date           DATE,                                  -- AC10; null when blank
  inspection_date     DATE NOT NULL,                         -- AC7; partition key; falls back to production_date
  quantity_total      BIGINT,                                -- O10 ship size
  status              VARCHAR(20) NOT NULL DEFAULT 'PENDING',-- A8 OK/NG, else computed
  total_measurements  INT NOT NULL DEFAULT 0,
  ok_count            INT NOT NULL DEFAULT 0,
  ng_count            INT NOT NULL DEFAULT 0,
  warn_count          INT NOT NULL DEFAULT 0,
  model_no            VARCHAR(100),                           -- A4 (normalized)
  part_name           VARCHAR(200),                           -- AA4
  part_no             VARCHAR(50),                            -- K4 customer code
  customer_name       VARCHAR(200),                           -- AL2 raw (kept even when customer_id null)
  inspector_name      VARCHAR(100),                           -- AX8
  approver_name       VARCHAR(100),                           -- AQ8
  source_file_path    VARCHAR(500),
  source_row_hash     VARCHAR(64),
  imported_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  etl_run_id          BIGINT,
  notes               VARCHAR(1000),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ,
  version             INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_oqc_lots UNIQUE (component_id, lot_no, production_date),
  CONSTRAINT ck_oqc_lots_status CHECK (status IN ('PENDING','OK','NG','PARTIAL_OK'))
);
CREATE INDEX idx_oqc_lots_inspection_date ON oqc_lots (inspection_date DESC);
CREATE INDEX idx_oqc_lots_component_date  ON oqc_lots (component_id, inspection_date DESC);
CREATE INDEX idx_oqc_lots_customer_date   ON oqc_lots (customer_id, inspection_date DESC);
CREATE INDEX idx_oqc_lots_status          ON oqc_lots (status);

-- RANGE-partitioned by month on inspection_date; PK is (id, inspection_date). Raw values only.
CREATE TABLE oqc_measurements (
  id                BIGINT GENERATED ALWAYS AS IDENTITY,
  oqc_lot_id        BIGINT NOT NULL REFERENCES oqc_lots(id) ON DELETE CASCADE,
  drawing_dim_id    BIGINT NOT NULL REFERENCES drawing_dimensions(id),
  cavity_no         INT NOT NULL DEFAULT 0,             -- OQC has no cavity → always 0
  measure_seq       INT NOT NULL,                       -- 1..5 (AK/AO/AS/AW/BA)
  value             NUMERIC(15,6),                      -- nullable; XOR with value_text
  value_text        VARCHAR(50),                        -- "OK"/"NG"/"△" or non-numeric range
  natural_key       VARCHAR(300) NOT NULL,
  source_row_hash   VARCHAR(64) NOT NULL,
  inspection_date   DATE NOT NULL,
  imported_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, inspection_date),
  CONSTRAINT ck_oqc_meas_value_xor CHECK ((value IS NULL) <> (value_text IS NULL))
) PARTITION BY RANGE (inspection_date);

-- Partitioned tables require a UNIQUE INDEX (not inline) including the partition key.
CREATE UNIQUE INDEX uk_oqc_meas_natural ON oqc_measurements (natural_key, inspection_date);
CREATE INDEX idx_oqc_meas_lot ON oqc_measurements (oqc_lot_id);
CREATE INDEX idx_oqc_meas_dim ON oqc_measurements (drawing_dim_id);

CREATE TABLE oqc_measurements_2026_01 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE oqc_measurements_2026_02 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE oqc_measurements_2026_03 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE oqc_measurements_2026_04 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE oqc_measurements_2026_05 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE oqc_measurements_2026_06 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE oqc_measurements_2026_07 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
CREATE TABLE oqc_measurements_2026_08 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');
CREATE TABLE oqc_measurements_2026_09 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-09-01') TO ('2026-10-01');
CREATE TABLE oqc_measurements_2026_10 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
CREATE TABLE oqc_measurements_2026_11 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE oqc_measurements_2026_12 PARTITION OF oqc_measurements FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE oqc_measurements_default PARTITION OF oqc_measurements DEFAULT;

-- Per-dimension verdict stored verbatim (D-OQC-1: OK/NG/WARN).
CREATE TABLE oqc_dimension_results (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  oqc_lot_id        BIGINT NOT NULL REFERENCES oqc_lots(id) ON DELETE CASCADE,
  drawing_dim_id    BIGINT NOT NULL REFERENCES drawing_dimensions(id),
  verdict           VARCHAR(10) NOT NULL,
  verdict_symbol    VARCHAR(4),
  imported_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_oqc_dim_result UNIQUE (oqc_lot_id, drawing_dim_id),
  CONSTRAINT ck_oqc_dim_verdict CHECK (verdict IN ('OK','NG','WARN'))
);
CREATE INDEX idx_oqc_dim_result_lot ON oqc_dimension_results (oqc_lot_id);

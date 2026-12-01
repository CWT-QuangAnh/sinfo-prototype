-- V7__iqc_tables.sql — per-source IQC tables (Stage B, B-IQC-parse).
-- Deviation D-IQC-1: the per-dimension verdict (3-state ○/△/×) is stored verbatim from the sheet
-- in iqc_dimension_results (not is_ok BOOLEAN, not self-computed); iqc_lots carries warn_count
-- because △ "Cảnh báo sát NG" is a first-class KPI. iqc_measurements stores raw values only.

-- No created_by/updated_by audit columns: lots are written by the IQC import service, not a human actor.
CREATE TABLE iqc_lots (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lot_no              VARCHAR(50) NOT NULL,
  component_id        BIGINT NOT NULL REFERENCES components(id),
  supplier_id         BIGINT NOT NULL REFERENCES suppliers(id),
  inspection_date     DATE NOT NULL,
  inspected_by_emp_id BIGINT REFERENCES employees(id),
  verified_by_user_id BIGINT REFERENCES users(id),
  verified_at         TIMESTAMPTZ,
  status              VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  total_measurements  INT NOT NULL DEFAULT 0,
  ok_count            INT NOT NULL DEFAULT 0,
  ng_count            INT NOT NULL DEFAULT 0,
  warn_count          INT NOT NULL DEFAULT 0,          -- △ "Cảnh báo sát NG" count (D-IQC-1)
  report_no           VARCHAR(40),                     -- e.g. "IQC-2026-001"
  source_file_path    VARCHAR(500),
  source_row_hash     VARCHAR(64),
  imported_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  etl_run_id          BIGINT,
  notes               VARCHAR(1000),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ,
  version             INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_iqc_lots UNIQUE (component_id, lot_no, inspection_date),
  CONSTRAINT ck_iqc_lots_status CHECK (status IN ('PENDING','OK','NG','PARTIAL_OK'))
);
CREATE INDEX idx_iqc_lots_inspection_date ON iqc_lots (inspection_date DESC);
CREATE INDEX idx_iqc_lots_component_date  ON iqc_lots (component_id, inspection_date DESC);
CREATE INDEX idx_iqc_lots_supplier_date   ON iqc_lots (supplier_id, inspection_date DESC);
CREATE INDEX idx_iqc_lots_status          ON iqc_lots (status);
CREATE INDEX idx_iqc_lots_report          ON iqc_lots (component_id, report_no);

-- RANGE-partitioned by month on inspection_date; PK is (id, inspection_date) per D-IQC-1.
-- No judgment column — verdicts live in iqc_dimension_results only.
CREATE TABLE iqc_measurements (
  id                BIGINT GENERATED ALWAYS AS IDENTITY,
  iqc_lot_id        BIGINT NOT NULL REFERENCES iqc_lots(id) ON DELETE CASCADE,
  drawing_dim_id    BIGINT NOT NULL REFERENCES drawing_dimensions(id),
  cavity_no         INT NOT NULL,                      -- cavity index (1-based)
  measure_seq       INT NOT NULL,
  value             NUMERIC(15,6) NOT NULL,            -- raw measured value only (D-IQC-1)
  natural_key       VARCHAR(300) NOT NULL,
  source_row_hash   VARCHAR(64) NOT NULL,
  inspection_date   DATE NOT NULL,
  imported_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, inspection_date)
) PARTITION BY RANGE (inspection_date);

-- Partitioned tables require a UNIQUE INDEX (not an inline CONSTRAINT) and it must include the partition key (inspection_date).
CREATE UNIQUE INDEX uk_iqc_meas_natural ON iqc_measurements (natural_key, inspection_date);
CREATE INDEX idx_iqc_meas_lot ON iqc_measurements (iqc_lot_id);
CREATE INDEX idx_iqc_meas_dim ON iqc_measurements (drawing_dim_id);

CREATE TABLE iqc_measurements_2026_01 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE iqc_measurements_2026_02 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE iqc_measurements_2026_03 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE iqc_measurements_2026_04 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE iqc_measurements_2026_05 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE iqc_measurements_2026_06 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE iqc_measurements_2026_07 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
CREATE TABLE iqc_measurements_2026_08 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');
CREATE TABLE iqc_measurements_2026_09 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-09-01') TO ('2026-10-01');
CREATE TABLE iqc_measurements_2026_10 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
CREATE TABLE iqc_measurements_2026_11 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE iqc_measurements_2026_12 PARTITION OF iqc_measurements FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE iqc_measurements_default PARTITION OF iqc_measurements DEFAULT;

-- Per-dimension verdict stored verbatim from sheet (D-IQC-1: 3-state ○/△/×).
CREATE TABLE iqc_dimension_results (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  iqc_lot_id        BIGINT NOT NULL REFERENCES iqc_lots(id) ON DELETE CASCADE,
  drawing_dim_id    BIGINT NOT NULL REFERENCES drawing_dimensions(id),
  verdict           VARCHAR(10) NOT NULL,              -- 'OK', 'NG', 'WARN'
  verdict_symbol    VARCHAR(4),                        -- '○', '△', '×' from source sheet
  imported_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_iqc_dim_result UNIQUE (iqc_lot_id, drawing_dim_id),
  CONSTRAINT ck_iqc_dim_verdict CHECK (verdict IN ('OK','NG','WARN'))
);
CREATE INDEX idx_iqc_dim_result_lot ON iqc_dimension_results (iqc_lot_id);

-- =====================================================
-- V6: ETL ingestion pipeline skeleton (SP-CORE)
--   - etl_file_state   : per-source file tracking (hash skip, fail count)
--   - etl_run_logs     : one row per pipeline run (audit)
--   - measurements     : generic normalized reading store (idempotent upsert)
--   - system_config    : runtime config (seed ETL keys)
-- =====================================================

CREATE TABLE etl_file_state (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_path           VARCHAR(500) NOT NULL,
  parser_type         VARCHAR(50) NOT NULL,
  last_mtime          TIMESTAMPTZ,
  last_size           BIGINT,
  last_hash           VARCHAR(64),
  last_processed_at   TIMESTAMPTZ,
  last_status         VARCHAR(20),
  consecutive_fails   INT NOT NULL DEFAULT 0,
  enabled             BOOLEAN NOT NULL DEFAULT true,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ,
  CONSTRAINT uk_etl_file_state_path UNIQUE (file_path)
);
CREATE INDEX idx_etl_file_state_parser_type ON etl_file_state (parser_type);

CREATE TABLE etl_run_logs (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_path         VARCHAR(500) NOT NULL,
  parser_type       VARCHAR(50) NOT NULL,
  trigger_type      VARCHAR(20) NOT NULL,
  started_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at       TIMESTAMPTZ,
  duration_ms       INT,
  status            VARCHAR(20) NOT NULL,
  row_count         INT NOT NULL DEFAULT 0,
  ok_count          INT NOT NULL DEFAULT 0,
  ng_count          INT NOT NULL DEFAULT 0,
  error_count       INT NOT NULL DEFAULT 0,
  errors_json       JSONB,
  triggered_by      BIGINT REFERENCES users(id),
  trace_id          VARCHAR(36),
  CONSTRAINT ck_etl_run_logs_status CHECK (status IN ('RUNNING','SUCCESS','PARTIAL','FAILED')),
  CONSTRAINT ck_etl_run_logs_trigger CHECK (trigger_type IN ('POLL','MANUAL','RETRY'))
);
CREATE INDEX idx_etl_run_logs_started_at ON etl_run_logs (started_at DESC);
CREATE INDEX idx_etl_run_logs_file_started ON etl_run_logs (file_path, started_at DESC);
CREATE INDEX idx_etl_run_logs_status ON etl_run_logs (status);

CREATE TABLE measurements (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_type       VARCHAR(50) NOT NULL,
  natural_key       VARCHAR(300) NOT NULL,
  drawing_code      VARCHAR(100),
  lot_no            VARCHAR(50),
  dimension_code    VARCHAR(50),
  cavity_no         INT,
  measure_seq       INT NOT NULL DEFAULT 0,
  value             NUMERIC(15,6),
  judgment          VARCHAR(10) NOT NULL,
  measured_at       DATE NOT NULL,
  source_file_path  VARCHAR(500),
  source_row_hash   VARCHAR(64) NOT NULL,
  etl_run_id        BIGINT,
  imported_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ,
  CONSTRAINT ck_measurements_judgment CHECK (judgment IN ('OK','NG','WARN'))
);
CREATE UNIQUE INDEX uk_measurements_natural ON measurements (source_type, natural_key);
CREATE INDEX idx_measurements_measured_at ON measurements (measured_at DESC);
CREATE INDEX idx_measurements_source_type ON measurements (source_type);

CREATE TABLE system_config (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  config_key      VARCHAR(100) NOT NULL,
  config_value    TEXT NOT NULL,
  value_type      VARCHAR(20) NOT NULL DEFAULT 'STRING',
  description     VARCHAR(500),
  is_sensitive    BOOLEAN NOT NULL DEFAULT false,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by      BIGINT REFERENCES users(id),
  CONSTRAINT uk_system_config_key UNIQUE (config_key)
);

INSERT INTO system_config (config_key, config_value, value_type, description) VALUES
  ('etl.poll_interval_seconds', '15',    'INT',  'Quartz polling interval (seconds)'),
  ('etl.max_retries',           '3',     'INT',  'Max retry on file read failure'),
  ('etl.polling_enabled',       'false', 'BOOL', 'Master on/off for scheduled polling');

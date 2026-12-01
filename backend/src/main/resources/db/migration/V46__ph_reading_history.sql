CREATE TABLE ph_reading_history (
    id            BIGSERIAL PRIMARY KEY,
    read_at       TIMESTAMPTZ NOT NULL UNIQUE,   -- natural key: one row per reading timestamp
    ph_stp_value  DOUBLE PRECISION,              -- nullable: a workbook row may carry only one system
    ph_wwtp_value DOUBLE PRECISION
);
-- UNIQUE(read_at) gives idempotent re-ingest AND backs day-range queries
-- (findByReadAtBetween...), so no extra index is needed.

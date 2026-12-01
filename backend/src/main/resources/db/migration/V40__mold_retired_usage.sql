-- V40__mold_retired_usage.sql — per-mold monthly usage history for the retired archive (the monthly
-- grid P..EF of sheet 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG': TOP row = delivered pcs, BOTTOM row = cumulative
-- %-of-lifespan). Child of mold_retired_log, written inside the same content-hash-gated full-refresh;
-- ON DELETE CASCADE so a parent wipe takes its points with it (no orphans). period_month is NULL for
-- the FY2016 annual column. cumulative_ratio MAY exceed 1.0 (used past rated life) — NUMERIC(7,4).
CREATE TABLE mold_retired_usage (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    retired_log_id    BIGINT NOT NULL REFERENCES mold_retired_log (id) ON DELETE CASCADE,
    period_year       INT    NOT NULL,
    period_month      INT,                   -- NULL = annual (FY2016) column
    delivered_pcs     BIGINT,
    cumulative_ratio  NUMERIC(7,4)
);
CREATE INDEX ix_mold_retired_usage_log ON mold_retired_usage (retired_log_id);

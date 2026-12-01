-- V39__mold_retired_sheet_state.sql — gate for the mold_retired_log full-refresh. Stores a SHA-256 of
-- the last-applied 'KHUÔN HỦY VÀ DỪNG SỬ DỤNG' sheet content (one row per source file) so an ingest
-- whose retired content is UNCHANGED skips the wholesale delete+reinsert. Without this the archive log is
-- wiped+rebuilt on every ingest — i.e. on any edit to the active 'UPDATE MOLD' sheet and on every dev
-- restart — churning id/etl_run_id for identical data. The hash covers add/remove/EDIT (a row-count
-- check would miss an in-place edit). See MoldRetiredLogWriter.
CREATE TABLE mold_retired_sheet_state (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_file_path  VARCHAR(500) NOT NULL,
    content_hash      VARCHAR(64)  NOT NULL,
    row_count         INT          NOT NULL,
    refreshed_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uk_mold_retired_sheet_state UNIQUE (source_file_path)
);

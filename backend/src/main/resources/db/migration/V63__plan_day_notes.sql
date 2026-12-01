-- V63__plan_day_notes.sql
-- Free-text note a QC user writes against one Block-06 plan day (why a day was late, what was done).
-- The day IS the key: plan days have no row of their own anywhere else in the schema — the day list on
-- /plan is computed on the fly from iqc_arrivals / oqc_arrivals.
CREATE TABLE plan_day_notes (
    day        DATE          PRIMARY KEY,
    note       VARCHAR(2000) NOT NULL,
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ   NOT NULL,
    version    INTEGER       NOT NULL DEFAULT 0
);

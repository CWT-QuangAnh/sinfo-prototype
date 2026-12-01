-- V9__iqc_inspection_mode.sql — persist the workbook's measurement mode (CAV/LOTNO) on the lot.
-- Nullable, NO default: existing rows predate this column and schedule-only lots have no
-- measurement file yet — null means "unknown / not yet measured" (honest, never fabricated).
ALTER TABLE iqc_lots ADD COLUMN inspection_mode VARCHAR(10);

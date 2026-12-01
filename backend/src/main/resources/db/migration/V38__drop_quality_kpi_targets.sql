-- V38: drop the dead quality_kpi_targets table (created V20). KPI/Mục tiêu targets now come entirely
-- from the qc_target settings (admin-editable), never from the parsed workbook — so nothing reads or
-- writes this table anymore (claim parser's target parsing + upsert were removed).
DROP TABLE IF EXISTS quality_kpi_targets;

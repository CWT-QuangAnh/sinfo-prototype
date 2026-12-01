-- One-time rebuild: every prior iqc_cav_missing_event row was computed with the supplier-agnostic,
-- UNION-of-generations logic that over-reported missing cavities. Truncating clears the frozen months
-- so the next refresh (dev boot / prod poll) recomputes ALL months under supplier-scoped,
-- newest-generation matching. Safe: the snapshot is a derived materialization, not a source of truth.
TRUNCATE TABLE iqc_cav_missing_event;

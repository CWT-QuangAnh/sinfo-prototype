-- IQC lots: one inspection event per (component_id, inspection_date).
-- Each measurement file is one component inspected once on one date; the sheet's LOT NO. cell
-- (a long composite like "2026.05.02/03/04/05 2026.04.12/13/...") is now only a stored label,
-- not part of the uniqueness key. So: widen lot_no, drop it from the unique key, and key lots
-- by (component_id, inspection_date) instead.

-- 1) Widen the label column (long composite labels were being truncated at 50, losing data).
ALTER TABLE iqc_lots ALTER COLUMN lot_no TYPE VARCHAR(255);

-- 2) Collapse any pre-existing duplicates so the new key applies: keep the newest lot per
--    (component_id, inspection_date); children (measurements/dim_results/defects) cascade.
DELETE FROM iqc_lots l
 USING iqc_lots dup
 WHERE l.component_id    = dup.component_id
   AND l.inspection_date = dup.inspection_date
   AND l.id < dup.id;

-- 3) Swap the uniqueness key from (component_id, lot_no, inspection_date) → (component_id, inspection_date).
ALTER TABLE iqc_lots DROP CONSTRAINT uk_iqc_lots;
ALTER TABLE iqc_lots ADD  CONSTRAINT uk_iqc_lots UNIQUE (component_id, inspection_date);

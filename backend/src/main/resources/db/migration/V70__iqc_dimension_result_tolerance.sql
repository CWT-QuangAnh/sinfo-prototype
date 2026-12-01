-- V70 — per-lot tolerance snapshot on iqc_dimension_results.
--
-- The customer types the tolerance into each measurement workbook, so the spec that a lot must be
-- judged by is the one printed on ITS OWN file, not the component-level drawing_dimensions row shared
-- by every lot of that component. tolerance_raw (the verbatim "±0.03" text) was already stored here;
-- these columns add the parsed window behind it so ingest and the read side grade from the same
-- numbers, and so re-saving a workbook with an edited tolerance re-grades that lot and only that lot.
--
-- Nullable: a dimension whose tolerance cell the parser cannot read ("Ngoại quan") has no window —
-- null means "not gradeable from this file", never "zero".
ALTER TABLE iqc_dimension_results ADD COLUMN tolerance_min NUMERIC(15,6);
ALTER TABLE iqc_dimension_results ADD COLUMN tolerance_max NUMERIC(15,6);

-- Where the window came from, so the UI can flag a lot graded off master (or off the inspector's
-- hand-typed glyph) instead of its own file — those are the untrustworthy rows (Rule 12).
--   FILE   — parsed from this workbook's own tolerance cell (the normal case)
--   MASTER — fallback to drawing_dimensions because the file's cell was unreadable
--   NONE   — no window anywhere; verdict came from the sheet's ○/△/× glyph
ALTER TABLE iqc_dimension_results ADD COLUMN tolerance_source VARCHAR(10) NOT NULL DEFAULT 'MASTER';
ALTER TABLE iqc_dimension_results ADD CONSTRAINT ck_iqc_dim_result_tol_source
  CHECK (tolerance_source IN ('FILE','MASTER','NONE'));

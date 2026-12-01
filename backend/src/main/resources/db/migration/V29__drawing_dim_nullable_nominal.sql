-- Allow attribute (non-numeric) drawing dimensions so every inspection-sheet position can be ingested.
-- The "Kích thước" cell is free-form: numeric ("0.23", "φ11.06") drives SPC, but some positions are
-- visual/attribute ("Ngoại quan" → OK/NG) with no numeric nominal or tolerance. Those were dropped on
-- ingest (NOT NULL nominal/tolerance), losing their measured values. Make the numeric spec optional and
-- keep the raw label so attribute positions land too. ck_drawing_tolerance stays: with NULL operands it
-- evaluates to NULL (i.e. not violated), so null specs pass.
ALTER TABLE drawing_dimensions ALTER COLUMN nominal       DROP NOT NULL;
ALTER TABLE drawing_dimensions ALTER COLUMN tolerance_min DROP NOT NULL;
ALTER TABLE drawing_dimensions ALTER COLUMN tolerance_max DROP NOT NULL;

-- Verbatim "Kích thước" text from the sheet (e.g. "φ11.06", "Ngoại quan", "2-1.08"), preserved for
-- display even when it is not a parseable number.
ALTER TABLE drawing_dimensions ADD COLUMN nominal_raw VARCHAR(100);

-- The inspector's per-sample evaluation glyph (○/△/✕) from the green INS.RECORD block (cols BE..BI)
-- of the OQC shipping sheet, mapped to OK/WARN/NG. Authoritative per-value judgment — preferred over
-- the tolerance-derived OK/NG when present. Nullable: blank glyph cells (e.g. text/CHECK items) leave
-- it null. ALTER on the partitioned parent propagates to every partition.
ALTER TABLE oqc_measurements ADD COLUMN sample_verdict VARCHAR(10);

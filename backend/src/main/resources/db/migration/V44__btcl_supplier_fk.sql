-- Link btcl_incident to the supplier master (was raw free-text only). The BTCL ETL now resolves
-- supplier_name → suppliers(id), auto-provisioning an ACTIVE master row when none matches (mirrors
-- the IQC upserter). supplier_name is kept as the verbatim sheet value (display + audit); supplier_id
-- is the resolved FK. Nullable: a blank supplier name yields no FK.
ALTER TABLE btcl_incident ADD COLUMN supplier_id BIGINT REFERENCES suppliers(id);

CREATE INDEX idx_btcl_incident_supplier_id ON btcl_incident (supplier_id);

-- Backfill existing rows by matching the verbatim name against an existing master code or name_vi
-- (trimmed, case-insensitive). Unmatched rows stay NULL; the next ETL pass resolves + auto-creates
-- them (the upserter heals a NULL supplier_id even on an otherwise unchanged row).
UPDATE btcl_incident b
SET supplier_id = s.id
FROM suppliers s
WHERE b.supplier_id IS NULL
  AND b.supplier_name IS NOT NULL
  AND (LOWER(TRIM(b.supplier_name)) = LOWER(TRIM(s.name_vi))
       OR LOWER(TRIM(b.supplier_name)) = LOWER(TRIM(s.code)));

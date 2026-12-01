-- Link customer_complaints to the customer master (was raw free-text only). The claim ETL now
-- resolves customer_name → customers(id), auto-provisioning an ACTIVE master row when none matches
-- (mirrors the OQC upserter). customer_name is kept as the verbatim sheet value (display + audit);
-- customer_id is the resolved FK. Nullable: a blank customer name yields no FK.
ALTER TABLE customer_complaints ADD COLUMN customer_id BIGINT REFERENCES customers(id);

CREATE INDEX idx_customer_complaints_customer_id ON customer_complaints (customer_id);

-- Backfill existing rows by matching the verbatim name against an existing master code or name_vi
-- (trimmed, case-insensitive). Unmatched rows stay NULL; the next ETL pass resolves + auto-creates
-- them (the upserter heals a NULL customer_id even on an otherwise unchanged row).
UPDATE customer_complaints cc
SET customer_id = c.id
FROM customers c
WHERE cc.customer_id IS NULL
  AND cc.customer_name IS NOT NULL
  AND (LOWER(TRIM(cc.customer_name)) = LOWER(TRIM(c.name_vi))
       OR LOWER(TRIM(cc.customer_name)) = LOWER(TRIM(c.code)));

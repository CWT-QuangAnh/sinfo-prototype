-- Align the OQC registry uniqueness with the ingest whitelist lookup. Ingest matches a file's code
-- case- and dash-insensitively (REPLACE(LOWER(TRIM(code)),'-','')), so two rows that differ only by
-- case or a formatting dash (e.g. "LY2144-001" vs "LY2144001") are the SAME product to the matcher —
-- registering both would make the match ambiguous. Replace V60's exact partial-unique indexes with
-- expression indexes over the same normalized form so the DB rejects such variants outright.
DROP INDEX uk_oqc_products_component_code_active;
DROP INDEX uk_oqc_products_customer_part_code_active;
CREATE UNIQUE INDEX uk_oqc_products_component_code_active
  ON oqc_products (REPLACE(LOWER(TRIM(component_code)), '-', ''))
  WHERE status = 'ACTIVE' AND component_code IS NOT NULL;
CREATE UNIQUE INDEX uk_oqc_products_customer_part_code_active
  ON oqc_products (REPLACE(LOWER(TRIM(customer_part_code)), '-', ''))
  WHERE status = 'ACTIVE' AND customer_part_code IS NOT NULL;

-- Re-key an OQC lot on (component, inspection date) — the inspection record's identity is "one
-- measurement per part per Ngày đo" (INS.DATE, AC7). The old key used lot_no + production_date
-- (both derived from the LOT NO yyMMdd), which carried the date only indirectly. inspection_date is
-- NOT NULL, so it is a safe unique-key column.
ALTER TABLE oqc_lots DROP CONSTRAINT uk_oqc_lots;
ALTER TABLE oqc_lots ADD CONSTRAINT uk_oqc_lots UNIQUE (component_id, inspection_date);

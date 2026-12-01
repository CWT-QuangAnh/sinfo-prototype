-- Mold gets a real supplier identity so "Mã thiếu CAV" can match IQC lots on (drawing_code + supplier).
-- Nullable + no backfill here: MoldUpserter heals supplier_id from supplier_name on the next ingest
-- (dev boot / prod poll), mirroring btcl_supplier_fk (V44).
ALTER TABLE mold_lifespans ADD COLUMN supplier_id BIGINT REFERENCES suppliers(id);
CREATE INDEX ix_mold_supplier_id ON mold_lifespans (supplier_id);

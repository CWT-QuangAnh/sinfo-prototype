ALTER TABLE iqc_cav_missing_event ADD COLUMN supplier_code varchar(50);

-- Backfill existing (frozen) snapshot rows that predate this column. The snapshot writer resolves the
-- code from the lot's supplier_id (iqc_lots.supplier_id -> suppliers.code); backfill from the same
-- source so historical rows are labelled by NCC code, consistent with newly-computed rows.
UPDATE iqc_cav_missing_event e
   SET supplier_code = s.code
  FROM iqc_lots l
  JOIN suppliers s ON s.id = l.supplier_id
 WHERE e.iqc_lot_id = l.id
   AND e.supplier_code IS NULL;

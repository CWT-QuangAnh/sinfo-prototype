-- Máy số joins the IPQC lot's natural key.
--
-- The factory runs one mã on two or three machines within the same shift, filing one phiếu each.
-- uk_ipqc_lots did not include machine_no, so those phiếu shared a key and IpqcResultUpserter
-- updated the first row in place instead of inserting the second — silently discarding 374 of 1993
-- COIL phiếu (18%) while etl_file_state still recorded SUCCESS.
--
-- machine_no must be NOT NULL: Postgres treats every NULL in a unique index as distinct, so leaving
-- it nullable would make the widened constraint stop deduplicating and let each poll append a copy.
-- '' is the unknown sentinel (WELD sheets carry no "Máy số" row) and leaves those keys as they were.
--
-- Widening a unique key can never violate it, so no existing row is at risk. Rows written before this
-- migration hold machine_no = NULL; they are backfilled to '' and re-ingested (see the runbook), since
-- a stored '' no longer matches the parsed '052' and would otherwise linger as an orphan.

UPDATE ipqc_lots SET machine_no = '' WHERE machine_no IS NULL;

ALTER TABLE ipqc_lots ALTER COLUMN machine_no SET DEFAULT '';
ALTER TABLE ipqc_lots ALTER COLUMN machine_no SET NOT NULL;

ALTER TABLE ipqc_lots DROP CONSTRAINT uk_ipqc_lots;
ALTER TABLE ipqc_lots ADD CONSTRAINT uk_ipqc_lots
    UNIQUE (machine, sku, inspection_date, shift, machine_no, seq);

-- V34: PIN files record several inspections per (sku, date, shift) — repeated shifts within a sheet
-- AND different model sheets sharing one bobin SKU — so add a per-group sequence to the lot natural
-- key. Existing machines always use seq=0 (no behavior change).
ALTER TABLE ipqc_lots ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ipqc_lots DROP CONSTRAINT uk_ipqc_lots;
ALTER TABLE ipqc_lots ADD CONSTRAINT uk_ipqc_lots
    UNIQUE (machine, sku, inspection_date, shift, seq);

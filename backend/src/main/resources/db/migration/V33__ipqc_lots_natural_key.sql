-- V33: business-key uniqueness for IPQC result lots, mirroring uk_iqc_lots / uk_oqc_lots.
-- A SKU is inspected once per shift per day, so (machine, sku, inspection_date, shift) is unique.
-- shift is always populated by the result parser (sheet suffix / Giờ column; 'NA' fallback).
ALTER TABLE ipqc_lots
    ADD CONSTRAINT uk_ipqc_lots UNIQUE (machine, sku, inspection_date, shift);

-- A PIN product is the triple (pin drawing, bobin drawing, model), not the pin drawing alone.
--
-- One pin drawing feeds several models: H09000000092 is the pin of 15TC, 50TC, 35AC, 15AC-001 and
-- 15AC-002, each on its own bobin. Neither drawing is unique on its own (bobin H09A18000004A3 is shared
-- by 15TC and 15TL, H18A30000003 by 35AC and 35AC(R)), but the (pin, bobin) pair names exactly one
-- model. Keyed on the pin alone, the registry held one model per pin — stamped on every model's lots —
-- and same-shift phiếu of two models sharing a pin told apart only by sheet order.

-- 1. Registry: an optional bobin narrows a code to one model. Entries without a bobin (every non-PIN
--    machine, and PIN codes not yet split per model) keep matching on (code, machine) alone.
ALTER TABLE ipqc_code_registry ADD COLUMN bobin VARCHAR(60);

DROP INDEX uk_ipqc_code_registry_code_machine_active;
CREATE UNIQUE INDEX uk_ipqc_code_registry_code_machine_active
  ON ipqc_code_registry (REPLACE(LOWER(TRIM(code)), '-', ''), machine,
                         COALESCE(REPLACE(LOWER(TRIM(bobin)), '-', ''), ''))
  WHERE status = 'ACTIVE';

-- 2. Lots: the bobin drawing joins the natural key so two models sharing a pin in the same shift are
--    two phiếu. bobin_drawing_no stays nullable (only PIN sheets carry it, and the phiếu header shows
--    a null as "no label"); the COALESCE keeps NULLs deduplicating as V74 explains for machine_no.
--    Widening a unique key can never violate it.
ALTER TABLE ipqc_lots DROP CONSTRAINT uk_ipqc_lots;
CREATE UNIQUE INDEX uk_ipqc_lots
  ON ipqc_lots (machine, sku, inspection_date, shift, machine_no, COALESCE(bobin_drawing_no, ''), seq);

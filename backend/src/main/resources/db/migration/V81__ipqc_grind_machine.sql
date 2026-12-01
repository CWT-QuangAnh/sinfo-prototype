-- GRIND (grinding machine) is the 7th IPQC machine. Its sheets carry lot-level fields that have no
-- column elsewhere (lot no, ...), kept as free-form jsonb on the lot.
ALTER TABLE ipqc_lots ADD COLUMN extra jsonb;

ALTER TABLE ipqc_lots DROP CONSTRAINT ck_ipqc_lots_machine;
ALTER TABLE ipqc_lots ADD CONSTRAINT ck_ipqc_lots_machine
    CHECK (machine IN ('JAM','COIL','WELD','PIN','ASSY','TAPE','GRIND'));

ALTER TABLE ipqc_code_registry DROP CONSTRAINT ck_ipqc_code_registry_machine;
ALTER TABLE ipqc_code_registry ADD CONSTRAINT ck_ipqc_code_registry_machine
    CHECK (machine IN ('JAM','COIL','ASSY','TAPE','PIN','WELD','GRIND'));

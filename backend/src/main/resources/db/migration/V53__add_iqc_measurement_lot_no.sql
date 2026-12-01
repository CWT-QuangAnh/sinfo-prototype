-- Per-sample Lot NO for LOTNO-mode measurement sheets. A LOTNO sheet stacks multiple lots in
-- col A (e.g. 112826 then 112310); the value was previously used only inside the dedup natural_key
-- and never persisted, so the detail matrix could only show the aggregate iqc_lots.lot_nos CSV for
-- every row. Nullable: CAV-mode sheets carry no per-sample lot, and rows ingested before this column
-- existed stay NULL until re-ingested.
ALTER TABLE iqc_measurements ADD COLUMN lot_no varchar(50);

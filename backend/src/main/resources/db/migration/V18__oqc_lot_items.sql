-- V18__oqc_lot_items.sql — per-lot OQC inspection snapshot (one row per File-2 item).
-- Decoupled from the shared drawing_dimensions master so check-type items and unseeded numeric
-- items persist (the phiếu shows every item). drawing_dim_id is set only when a numeric item
-- resolves to master (for SPC linking + query-time per-sample tolerance). Verdict moves here from
-- oqc_dimension_results; that table is dropped in V19 once its entity/repo are retired (the
-- shared ddl-auto=validate would reject a mapped entity whose table no longer exists).
CREATE TABLE oqc_lot_items (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  oqc_lot_id        BIGINT NOT NULL REFERENCES oqc_lots(id) ON DELETE CASCADE,
  source_row        INT NOT NULL,                       -- 0-based POI source row: the stable per-item key
  seq               INT NOT NULL,                       -- col A display No.; carried across an A-merge so
                                                        -- two rows can share it (NOT unique — see source_row)
  group_name        VARCHAR(120),                       -- B-anchored multi-row merge; null when ungrouped
  item_name         VARCHAR(200) NOT NULL,              -- col B / E / I per merge geometry
  spec_raw          VARCHAR(200),                       -- col R verbatim ("Quy cách")
  method            VARCHAR(120),                       -- col Z
  item_type         VARCHAR(10) NOT NULL,               -- DIM | CHECK
  drawing_dim_id    BIGINT REFERENCES drawing_dimensions(id),  -- nullable
  verdict           VARCHAR(10),                        -- OK/WARN/NG; null = unknown (unresolved numeric)
  verdict_symbol    VARCHAR(4),
  natural_key       VARCHAR(300) NOT NULL,
  source_row_hash   VARCHAR(64) NOT NULL,
  imported_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_oqc_lot_items UNIQUE (oqc_lot_id, source_row),
  CONSTRAINT ck_oqc_lot_item_type CHECK (item_type IN ('DIM','CHECK')),
  CONSTRAINT ck_oqc_lot_item_verdict CHECK (verdict IS NULL OR verdict IN ('OK','NG','WARN'))
);
-- uk_oqc_lot_items already indexes (oqc_lot_id, source_row), which also serves the seq-ordered
-- detail read (source_row order == sheet order == seq non-decreasing).

-- Link every sample to its snapshot item; allow samples without a master dimension.
ALTER TABLE oqc_measurements ADD COLUMN oqc_lot_item_id BIGINT REFERENCES oqc_lot_items(id);
ALTER TABLE oqc_measurements ALTER COLUMN drawing_dim_id DROP NOT NULL;
CREATE INDEX idx_oqc_meas_lot_item ON oqc_measurements (oqc_lot_item_id);

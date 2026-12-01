-- One row per CAV-mode IQC inspection event (lot) that is missing ≥1 mold cavity.
-- Materialized by CavMissingSnapshotService; frozen per month for durability.
CREATE TABLE iqc_cav_missing_event (
    iqc_lot_id      BIGINT       NOT NULL PRIMARY KEY,   -- the IQC lot id (assigned, not generated)
    period_ym       VARCHAR(7)   NOT NULL,               -- 'YYYY-MM' of inspection_date
    inspection_date DATE         NOT NULL,               -- 'ngày đo'
    drawing_code    VARCHAR(100) NOT NULL,
    lot_no          VARCHAR(255),                          -- mirrors iqc_lots.lot_no width (real lot numbers exceed 50)
    part_name       VARCHAR(255),
    supplier_name   VARCHAR(255),
    total_cav       INT          NOT NULL,               -- |defined|
    defined_cavs    TEXT         NOT NULL,               -- CSV of the FROZEN spec set (durability anchor)
    measured_cavs   TEXT         NOT NULL,               -- CSV of cavities measured in THIS event
    missing_cavs    TEXT         NOT NULL,               -- CSV of defined − measured-in-event (non-empty)
    missing_count   INT          NOT NULL,
    measured_count  INT          NOT NULL,
    cav_range       VARCHAR(40),
    frozen          BOOLEAN      NOT NULL DEFAULT FALSE,
    etl_run_id      BIGINT,
    computed_at     TIMESTAMPTZ  NOT NULL
);
CREATE INDEX ix_cav_missing_event_period ON iqc_cav_missing_event (period_ym);
CREATE INDEX ix_cav_missing_event_code   ON iqc_cav_missing_event (drawing_code);

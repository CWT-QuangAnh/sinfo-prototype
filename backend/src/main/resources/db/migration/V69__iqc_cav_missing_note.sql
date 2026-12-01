-- Durable, user-entered note ("lý do thiếu CAV") for a CAV-missing inspection event.
-- Kept in its OWN table (not on iqc_cav_missing_event) because that snapshot is rewritten every
-- refresh — current-month rows are deleted+reinserted and a row vanishes once the lot measures all
-- cavities. Keying by iqc_lot_id (stable across re-ingest) lets the note survive and rejoin at read.
CREATE TABLE iqc_cav_missing_note (
    iqc_lot_id BIGINT       NOT NULL PRIMARY KEY,   -- the IQC lot id (logical key, no hard FK)
    note       TEXT         NOT NULL,
    updated_by VARCHAR(100),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

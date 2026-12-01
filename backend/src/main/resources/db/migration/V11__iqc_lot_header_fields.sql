-- Phiếu-đo detail parity: header fields parsed from the 受入检查报告书VN sheet.
-- All nullable: older rows and any file missing a cell render an honest "—".
ALTER TABLE iqc_lots
    ADD COLUMN rev                   VARCHAR(20),
    ADD COLUMN part_name             VARCHAR(200),
    ADD COLUMN lot_quantity          BIGINT,
    ADD COLUMN sample_quantity       INTEGER,
    ADD COLUMN aql                   VARCHAR(20),
    ADD COLUMN inspection_level      VARCHAR(20),
    ADD COLUMN inspection_adjustment VARCHAR(40),
    ADD COLUMN room_temperature      VARCHAR(20),
    ADD COLUMN rohs                  VARCHAR(40),
    ADD COLUMN inspector_name        VARCHAR(100),
    ADD COLUMN approver_name         VARCHAR(100),
    ADD COLUMN confirmer_name        VARCHAR(100),
    ADD COLUMN lot_nos               VARCHAR(500);

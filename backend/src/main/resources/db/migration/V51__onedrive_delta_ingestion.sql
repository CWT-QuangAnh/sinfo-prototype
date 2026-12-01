-- OneDrive delta-query ingestion: id-tracking column + cursor + folder index.

ALTER TABLE etl_file_state ADD COLUMN drive_item_id VARCHAR(200);
CREATE UNIQUE INDEX uk_etl_file_state_drive_item_id
    ON etl_file_state (drive_item_id) WHERE drive_item_id IS NOT NULL;

CREATE TABLE etl_delta_cursor (
    provider_id     VARCHAR(20)  NOT NULL,
    folder          VARCHAR(500) NOT NULL,
    folder_item_id  VARCHAR(200) NOT NULL,
    delta_link      TEXT         NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_etl_delta_cursor PRIMARY KEY (provider_id, folder)
);

CREATE TABLE etl_drive_folder (
    drive_item_id VARCHAR(200) PRIMARY KEY,
    parent_id     VARCHAR(200),
    name          VARCHAR(400) NOT NULL,
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

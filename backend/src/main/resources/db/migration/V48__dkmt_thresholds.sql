-- V48: ĐKMT grouping + per-area seasonal thresholds.
-- (1) factory/floor group the wall tile by Nhà máy · Tầng.
-- (2) dkmt_area_threshold holds per-area, per-season alert bounds; NULL min/max = no bound that
--     side (e.g. "Dưới 29°C" → temp_min NULL, temp_max 29). Admin-owned master data — the Kiza
--     provisioner/poller never writes here, only temperature/humidity on dkmt_area.
ALTER TABLE dkmt_area ADD COLUMN factory VARCHAR(20);
ALTER TABLE dkmt_area ADD COLUMN floor   VARCHAR(20);

CREATE TABLE dkmt_area_threshold (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    area_id       BIGINT  NOT NULL,
    season        VARCHAR(8) NOT NULL,            -- 'COLD' | 'HOT'
    temp_min      DOUBLE PRECISION,               -- NULL = no lower bound
    temp_max      DOUBLE PRECISION,               -- NULL = no upper bound
    humidity_min  INT,
    humidity_max  INT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ,
    version       INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_dkmt_threshold_area FOREIGN KEY (area_id) REFERENCES dkmt_area (id) ON DELETE CASCADE,
    CONSTRAINT uk_dkmt_threshold_area_season UNIQUE (area_id, season)
);
CREATE INDEX ix_dkmt_threshold_area ON dkmt_area_threshold (area_id);

-- V37: ĐKMT environmental-monitoring areas (Block 08). One row = one area (khu vực) binding a
-- physical sensor to a wall label. temperature/humidity hold the latest reading (null until set
-- by the sensor integration). Thresholds are global config (smtv.dkmt.*), not stored per area.
CREATE TABLE dkmt_area (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sensor_code    VARCHAR(100) NOT NULL,           -- sensor API binding key
    name           VARCHAR(255) NOT NULL,           -- tên KV (full area name)
    code           VARCHAR(50)  NOT NULL,           -- mã KV (short wall label, e.g. "T1·NM1")
    temperature    DOUBLE PRECISION,                -- latest °C reading
    humidity       INT,                             -- latest % reading
    display_order  INT NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ,
    version        INT NOT NULL DEFAULT 0,
    CONSTRAINT uk_dkmt_area_sensor_code UNIQUE (sensor_code)
);
CREATE INDEX ix_dkmt_area_order ON dkmt_area (display_order, id);

CREATE TABLE ph_reading (
    id            INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    read_at       TIMESTAMPTZ,
    ph_stp_value  DOUBLE PRECISION,
    ph_wwtp_value DOUBLE PRECISION
);

-- Singleton snapshot: exactly one row, seeded empty. The CHECK (id = 1) makes the
-- single-row contract explicit so a second INSERT would fail loudly.
INSERT INTO ph_reading (id) VALUES (1);

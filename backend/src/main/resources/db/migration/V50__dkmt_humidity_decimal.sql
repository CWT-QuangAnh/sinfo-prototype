-- V50: keep the latest relative-humidity reading at 2 decimal places (was INT, rounded).
-- The Kiza sensor reports values like 67.69 %RH; storing INT discarded the fraction.
ALTER TABLE dkmt_area ALTER COLUMN humidity TYPE DOUBLE PRECISION;

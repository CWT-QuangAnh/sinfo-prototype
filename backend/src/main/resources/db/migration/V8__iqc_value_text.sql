-- V8__iqc_value_text.sql — store non-numeric inspection results (DEV-4).
-- DEV-4: persist non-numeric inspection results (range "10.06/10.08", visual "OK") previously dropped at
-- parse. value becomes nullable; exactly one of value/value_text is set per sample.
ALTER TABLE iqc_measurements ALTER COLUMN value DROP NOT NULL;
ALTER TABLE iqc_measurements ADD COLUMN value_text VARCHAR(50);
ALTER TABLE iqc_measurements
  ADD CONSTRAINT ck_iqc_meas_value_xor CHECK ((value IS NULL) <> (value_text IS NULL));

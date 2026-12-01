-- Phiếu-đo parity (G2): record how many overflow VN continuation sheets the source workbook carried
-- that were NOT parsed (their physical layout reuses sample seq/cav ids across sheets, so a blind
-- merge would mis-align distinct physical pieces — see IqcMeasurementParser). Non-zero drives an honest
-- "matrix shows only the main sheet" notice instead of silently dropping the extra sheets.
ALTER TABLE iqc_lots
    ADD COLUMN overflow_sheet_count INTEGER NOT NULL DEFAULT 0;

-- Phiếu-đo detail parity: surface the per-position dimension name ("Mục" row, e.g. "Chiều rộng")
-- and the human tolerance notation ("±0.03", "+0.02/-0.03") that the parser already reads
-- (ParsedDimension.name / .toleranceRaw) but were dropped before the detail DTO. Stored per-lot
-- alongside the sheet verdict, both nullable: older rows / a file missing the cell render an honest "—".
ALTER TABLE iqc_dimension_results
    ADD COLUMN dimension_name VARCHAR(100),
    ADD COLUMN tolerance_raw  VARCHAR(40);

-- Third arrival result: "Đang Ktra" (đang kiểm tra) — the lot is under inspection with no verdict yet.
-- Stored as the ASCII token CHECKING, matching the existing OK/NG convention.
-- Both columns were sized for the two-token world (2 and 4 chars) and must be widened first.
ALTER TABLE iqc_arrivals ALTER COLUMN quality TYPE VARCHAR(16);
ALTER TABLE oqc_arrivals ALTER COLUMN ket_qua TYPE VARCHAR(16);

-- The CHECK is relaxed to three values, NOT dropped: an unknown token must still fail loudly rather
-- than silently land in the plan counts.
ALTER TABLE oqc_arrivals DROP CONSTRAINT ck_oqc_arrivals_ket_qua;
ALTER TABLE oqc_arrivals
    ADD CONSTRAINT ck_oqc_arrivals_ket_qua
    CHECK (ket_qua IS NULL OR ket_qua IN ('OK', 'NG', 'CHECKING'));

-- V59__oqc_arrivals_ket_qua.sql — File-1 production-plan per-row result.
-- New "KẾT QUẢ" column on the plan sheet: OK / NG / blank. Drives the OQC wall tile OK/NG
-- (OqcSummaryService), replacing the measured-lot source. NULL = blank ("chưa có kết quả").
ALTER TABLE oqc_arrivals ADD COLUMN ket_qua VARCHAR(2);
ALTER TABLE oqc_arrivals
    ADD CONSTRAINT ck_oqc_arrivals_ket_qua CHECK (ket_qua IS NULL OR ket_qua IN ('OK', 'NG'));

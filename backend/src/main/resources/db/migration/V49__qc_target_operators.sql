-- Per-target comparison operator for the "Mục tiêu" captions (display-only; EQ hides the sign on
-- the wall). Defaults reproduce the operators that were previously hardcoded in the frontend i18n,
-- so nothing on the wall changes until an admin edits a target.
ALTER TABLE qc_target
    ADD COLUMN claim_target_op         VARCHAR(8) NOT NULL DEFAULT 'EQ',
    ADD COLUMN quality_info_target_op  VARCHAR(8) NOT NULL DEFAULT 'EQ',
    ADD COLUMN cooperation_target_op   VARCHAR(8) NOT NULL DEFAULT 'EQ',
    ADD COLUMN btcl_max_defect_rate_op VARCHAR(8) NOT NULL DEFAULT 'LTE',
    ADD COLUMN iqc_ok_target_op        VARCHAR(8) NOT NULL DEFAULT 'GTE',
    ADD COLUMN oqc_ok_target_op        VARCHAR(8) NOT NULL DEFAULT 'EQ',
    ADD COLUMN ipqc_target_op          VARCHAR(8) NOT NULL DEFAULT 'GTE';

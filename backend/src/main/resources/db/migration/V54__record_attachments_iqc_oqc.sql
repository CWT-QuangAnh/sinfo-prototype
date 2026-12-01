-- V54__record_attachments_iqc_oqc.sql
-- Widen record_attachments.owner_type to also accept IQC/OQC lots (Đối sách file uploads),
-- alongside the existing CLAIM/BTCL owners from V26.
ALTER TABLE record_attachments DROP CONSTRAINT chk_record_attachments_owner_type;
ALTER TABLE record_attachments ADD CONSTRAINT chk_record_attachments_owner_type
    CHECK (owner_type IN ('CLAIM','BTCL','IQC','OQC'));

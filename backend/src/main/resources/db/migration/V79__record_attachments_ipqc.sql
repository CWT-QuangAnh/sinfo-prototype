-- V79__record_attachments_ipqc.sql
-- Widen record_attachments.owner_type to also accept IPQC lots (Đối sách file uploads),
-- alongside CLAIM/BTCL (V26) and IQC/OQC (V54).
ALTER TABLE record_attachments DROP CONSTRAINT chk_record_attachments_owner_type;
ALTER TABLE record_attachments ADD CONSTRAINT chk_record_attachments_owner_type
    CHECK (owner_type IN ('CLAIM','BTCL','IQC','OQC','IPQC'));

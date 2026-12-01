-- V26__record_attachments.sql
-- Generic per-record document attachments, shared by the Claim (Khiếu nại KH) and BTCL verticals.
-- owner_id is an FK-by-convention to customer_complaints.id / btcl_incident.id (polymorphic — no DB FK).
CREATE TABLE record_attachments (
    id            BIGSERIAL    PRIMARY KEY,
    owner_type    VARCHAR(20)  NOT NULL,
    owner_id      BIGINT       NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type  VARCHAR(120) NOT NULL,
    size_bytes    BIGINT       NOT NULL,
    storage_key   VARCHAR(200) NOT NULL,
    uploaded_by   VARCHAR(100),
    uploaded_at   TIMESTAMPTZ  NOT NULL,
    version       INTEGER      NOT NULL DEFAULT 0,
    CONSTRAINT chk_record_attachments_owner_type CHECK (owner_type IN ('CLAIM','BTCL')),
    CONSTRAINT uq_record_attachments_storage_key UNIQUE (storage_key)
);

CREATE INDEX idx_record_attachments_owner ON record_attachments (owner_type, owner_id);

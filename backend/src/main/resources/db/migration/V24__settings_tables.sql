-- V24: Settings — QC targets + NG-alert config.
-- Config STORAGE only; the email-dispatch side of NG alerts is intentionally not implemented.

-- Single-row table of yearly/quality targets behind the Settings "Mục tiêu" screen.
CREATE TABLE qc_target (
    id                    SMALLINT      PRIMARY KEY DEFAULT 1,
    claim_target          INT           NOT NULL DEFAULT 0,      -- Khiếu nại: CLAIM (vụ/năm)
    quality_info_target   INT           NOT NULL DEFAULT 2,      -- Khiếu nại: Thông tin CL (vụ/năm)
    cooperation_target    INT           NOT NULL DEFAULT 0,      -- Khiếu nại: Hợp tác ĐT (vụ/năm)
    btcl_max_defect_rate  NUMERIC(5,2)  NOT NULL DEFAULT 0.50,   -- BTCL tỷ lệ lỗi ≤ (%)
    iqc_ok_target         NUMERIC(5,2)  NOT NULL DEFAULT 99.00,  -- IQC tỷ lệ OK ≥ (%)
    oqc_ok_target         NUMERIC(5,2)  NOT NULL DEFAULT 100.00, -- OQC tỷ lệ OK = (%)
    ipqc_target           NUMERIC(5,2)  NOT NULL DEFAULT 99.30,  -- IPQC mục tiêu (%)
    updated_at            TIMESTAMPTZ,
    updated_by            BIGINT,
    version               INT           NOT NULL DEFAULT 0,
    CONSTRAINT ck_qc_target_singleton CHECK (id = 1)
);
INSERT INTO qc_target (id) VALUES (1);

-- Single-row master switch: when off, no NG email is sent (dispatch side not yet built).
CREATE TABLE alert_config (
    id               SMALLINT     PRIMARY KEY DEFAULT 1,
    ng_mail_enabled  BOOLEAN      NOT NULL DEFAULT FALSE,
    updated_at       TIMESTAMPTZ,
    updated_by       BIGINT,
    version          INT          NOT NULL DEFAULT 0,
    CONSTRAINT ck_alert_config_singleton CHECK (id = 1)
);
INSERT INTO alert_config (id) VALUES (1);

-- Recipients of NG-detection emails. (Storage only; dispatch not yet implemented.)
CREATE TABLE alert_recipient (
    id               BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name        VARCHAR(200) NOT NULL,
    email            VARCHAR(255) NOT NULL,
    department       VARCHAR(200),
    receive_ng_mail  BOOLEAN      NOT NULL DEFAULT TRUE,
    sort_order       INT          NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ
);

-- IPQC code registry ("Mã IPQC"): admin-managed whitelist of codes valid for IPQC result ingest.
-- Each entry is scoped to one machine (JAM/COIL/ASSY/TAPE/PIN/WELD). An IPQC lot is ingested only if
-- its (parsed sku, machine) matches an ACTIVE entry here; the entry's `model` overrides the Excel model.
-- Separate from the auto-provisioning masters, exactly as iqc_component_registry / oqc_products are.
CREATE TABLE ipqc_code_registry (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        VARCHAR(100) NOT NULL,
  name        VARCHAR(200),
  model       VARCHAR(60),
  machine     VARCHAR(8) NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  BIGINT REFERENCES users(id),
  updated_at  TIMESTAMPTZ,
  updated_by  BIGINT REFERENCES users(id),
  version     INT NOT NULL DEFAULT 0,
  CONSTRAINT ck_ipqc_code_registry_status  CHECK (status IN ('ACTIVE','INACTIVE')),
  CONSTRAINT ck_ipqc_code_registry_machine CHECK (machine IN ('JAM','COIL','ASSY','TAPE','PIN','WELD'))
);

-- Normalized-code + machine uniqueness among ACTIVE rows: matches the ingest matcher exactly, so a
-- dash/case variant cannot create a second ACTIVE entry for the same (code, machine).
CREATE UNIQUE INDEX uk_ipqc_code_registry_code_machine_active
  ON ipqc_code_registry (REPLACE(LOWER(TRIM(code)), '-', ''), machine)
  WHERE status = 'ACTIVE';

CREATE INDEX idx_ipqc_code_registry_status  ON ipqc_code_registry (status);
CREATE INDEX idx_ipqc_code_registry_machine ON ipqc_code_registry (machine);

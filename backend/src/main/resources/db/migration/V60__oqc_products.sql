-- OQC product registry ("Mã OQC"): a whitelist of products valid for OQC measurement ingest.
-- The measurement file's AL2 customer name is unstable, so a matched registry row is the source
-- of truth for the customer. A file matches by component_code (Mã linh kiện, ↔ file K5) OR
-- customer_part_code (Mã phía KH, ↔ file K4). At least one code is required per row; each non-null
-- code is unique among ACTIVE rows so a file matches at most one row (deterministic customer).
CREATE TABLE oqc_products (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  component_name      VARCHAR(200),
  component_code      VARCHAR(100),
  customer_part_code  VARCHAR(100),
  model               VARCHAR(100),
  customer_id         BIGINT NOT NULL REFERENCES customers(id),
  status              VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by          BIGINT REFERENCES users(id),
  updated_at          TIMESTAMPTZ,
  updated_by          BIGINT REFERENCES users(id),
  version             INT NOT NULL DEFAULT 0,
  CONSTRAINT ck_oqc_products_status CHECK (status IN ('ACTIVE','INACTIVE')),
  CONSTRAINT ck_oqc_products_has_code
    CHECK (component_code IS NOT NULL OR customer_part_code IS NOT NULL)
);
CREATE UNIQUE INDEX uk_oqc_products_component_code_active
  ON oqc_products (component_code) WHERE status = 'ACTIVE' AND component_code IS NOT NULL;
CREATE UNIQUE INDEX uk_oqc_products_customer_part_code_active
  ON oqc_products (customer_part_code) WHERE status = 'ACTIVE' AND customer_part_code IS NOT NULL;
CREATE INDEX idx_oqc_products_customer_id ON oqc_products (customer_id);
CREATE INDEX idx_oqc_products_status ON oqc_products (status);

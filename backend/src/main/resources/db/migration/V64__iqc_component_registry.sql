-- IQC component registry ("Mã linh kiện"): admin-managed whitelist of component codes valid for
-- IQC arrival / measurement / mold ingest. Each entry carries 1..N suppliers (NCC). A record is
-- processed only if its (component code, resolved supplier) pair matches an ACTIVE entry here.
-- Separate from the auto-provisioning `components` master (which would defeat a whitelist), exactly
-- as `oqc_products` is separate from `components`.
CREATE TABLE iqc_component_registry (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(200),
  code        VARCHAR(100) NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by  BIGINT REFERENCES users(id),
  updated_at  TIMESTAMPTZ,
  updated_by  BIGINT REFERENCES users(id),
  version     INT NOT NULL DEFAULT 0,
  CONSTRAINT ck_iqc_component_registry_status CHECK (status IN ('ACTIVE','INACTIVE'))
);

-- Normalized-code uniqueness among ACTIVE rows: matches the ingest matcher exactly, so a dash/case
-- variant cannot create a second ACTIVE entry for the same code.
CREATE UNIQUE INDEX uk_iqc_component_registry_code_active
  ON iqc_component_registry (REPLACE(LOWER(TRIM(code)), '-', ''))
  WHERE status = 'ACTIVE';

CREATE INDEX idx_iqc_component_registry_status ON iqc_component_registry (status);

CREATE TABLE iqc_component_registry_suppliers (
  entry_id    BIGINT NOT NULL REFERENCES iqc_component_registry(id) ON DELETE CASCADE,
  -- ON DELETE CASCADE (symmetric with entry_id). SupplierService hard-deletes a supplier only when
  -- nothing references it, and its guard (SupplierRepository.isReferencedByAnyData) now also checks
  -- this table — so a supplier still linked to a registry entry cannot be deleted and this cascade
  -- effectively never fires in prod. It exists mainly so the shared test container's supplier
  -- teardowns (DELETE FROM suppliers) don't FK-fail on stale registry links.
  supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, supplier_id)
);
CREATE INDEX idx_iqc_comp_reg_suppliers_supplier ON iqc_component_registry_suppliers (supplier_id);

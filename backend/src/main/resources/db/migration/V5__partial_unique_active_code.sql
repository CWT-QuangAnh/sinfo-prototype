-- Soft-delete sets status=INACTIVE and keeps the row, but the original uk_*_code constraints were
-- unconditional, so a soft-deleted code could never be re-created (the ghost row kept the code
-- forever). Scope uniqueness to ACTIVE rows via a partial unique index: a code is free again once
-- its row is soft-deleted, while two LIVE rows still cannot share a code. The app-level duplicate
-- check (existsByCodeAndStatus(..., ACTIVE)) is scoped to match.

ALTER TABLE customers    DROP CONSTRAINT uk_customers_code;
CREATE UNIQUE INDEX uk_customers_code_active    ON customers    (code) WHERE status = 'ACTIVE';

ALTER TABLE suppliers    DROP CONSTRAINT uk_suppliers_code;
CREATE UNIQUE INDEX uk_suppliers_code_active    ON suppliers    (code) WHERE status = 'ACTIVE';

ALTER TABLE categories   DROP CONSTRAINT uk_categories_code;
CREATE UNIQUE INDEX uk_categories_code_active   ON categories   (code) WHERE status = 'ACTIVE';

ALTER TABLE lines        DROP CONSTRAINT uk_lines_code;
CREATE UNIQUE INDEX uk_lines_code_active        ON lines        (code) WHERE status = 'ACTIVE';

ALTER TABLE defect_types DROP CONSTRAINT uk_defect_types_code;
CREATE UNIQUE INDEX uk_defect_types_code_active ON defect_types (code) WHERE status = 'ACTIVE';

ALTER TABLE employees    DROP CONSTRAINT uk_employees_code;
CREATE UNIQUE INDEX uk_employees_code_active    ON employees    (code) WHERE status = 'ACTIVE';

ALTER TABLE components   DROP CONSTRAINT uk_components_code;
CREATE UNIQUE INDEX uk_components_code_active   ON components   (code) WHERE status = 'ACTIVE';

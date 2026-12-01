-- =====================================================
-- V2: Master data + drawing dimensions
-- =====================================================

CREATE TABLE customers (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(50) NOT NULL,
  name_vi       VARCHAR(200) NOT NULL,
  name_ja       VARCHAR(200),
  country       VARCHAR(2),
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    BIGINT REFERENCES users(id),
  updated_at    TIMESTAMPTZ,
  updated_by    BIGINT REFERENCES users(id),
  version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_customers_code UNIQUE (code),
  CONSTRAINT ck_customers_status CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE INDEX idx_customers_status ON customers (status);

CREATE TABLE suppliers (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(50) NOT NULL,
  name_vi       VARCHAR(200) NOT NULL,
  name_ja       VARCHAR(200),
  contact_name  VARCHAR(100),
  contact_email VARCHAR(200),
  contact_phone VARCHAR(50),
  address       VARCHAR(500),
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    BIGINT REFERENCES users(id),
  updated_at    TIMESTAMPTZ,
  updated_by    BIGINT REFERENCES users(id),
  version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_suppliers_code UNIQUE (code),
  CONSTRAINT ck_suppliers_status CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE INDEX idx_suppliers_status ON suppliers (status);

CREATE TABLE categories (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(50) NOT NULL,
  name_vi       VARCHAR(200) NOT NULL,
  name_ja       VARCHAR(200),
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    BIGINT REFERENCES users(id),
  updated_at    TIMESTAMPTZ,
  updated_by    BIGINT REFERENCES users(id),
  version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_categories_code UNIQUE (code),
  CONSTRAINT ck_categories_status CHECK (status IN ('ACTIVE','INACTIVE'))
);

CREATE TABLE lines (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(50) NOT NULL,
  name_vi       VARCHAR(200) NOT NULL,
  name_ja       VARCHAR(200),
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    BIGINT REFERENCES users(id),
  updated_at    TIMESTAMPTZ,
  updated_by    BIGINT REFERENCES users(id),
  version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_lines_code UNIQUE (code),
  CONSTRAINT ck_lines_status CHECK (status IN ('ACTIVE','INACTIVE'))
);

CREATE TABLE defect_types (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(50) NOT NULL,
  name_vi       VARCHAR(200) NOT NULL,
  name_ja       VARCHAR(200),
  cause_group   VARCHAR(20) NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    BIGINT REFERENCES users(id),
  updated_at    TIMESTAMPTZ,
  updated_by    BIGINT REFERENCES users(id),
  version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_defect_types_code UNIQUE (code),
  CONSTRAINT ck_defect_types_cause_group CHECK (cause_group IN ('DESIGN','PRODUCTION','SUPPLIER')),
  CONSTRAINT ck_defect_types_status CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE INDEX idx_defect_types_cause_group ON defect_types (cause_group);

CREATE TABLE employees (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(50) NOT NULL,
  full_name     VARCHAR(200) NOT NULL,
  position      VARCHAR(100),
  department    VARCHAR(100),
  user_id       BIGINT REFERENCES users(id),
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    BIGINT REFERENCES users(id),
  updated_at    TIMESTAMPTZ,
  updated_by    BIGINT REFERENCES users(id),
  version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_employees_code UNIQUE (code),
  CONSTRAINT ck_employees_status CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE INDEX idx_employees_user_id ON employees (user_id);

CREATE TABLE components (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code            VARCHAR(100) NOT NULL,
  name_vi         VARCHAR(300) NOT NULL,
  name_ja         VARCHAR(300),
  drawing_no      VARCHAR(100),
  supplier_id     BIGINT REFERENCES suppliers(id),
  category_id     BIGINT REFERENCES categories(id),
  customer_id     BIGINT REFERENCES customers(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by      BIGINT REFERENCES users(id),
  updated_at      TIMESTAMPTZ,
  updated_by      BIGINT REFERENCES users(id),
  version         INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_components_code UNIQUE (code),
  CONSTRAINT ck_components_status CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE INDEX idx_components_supplier_id ON components (supplier_id);
CREATE INDEX idx_components_category_id ON components (category_id);
CREATE INDEX idx_components_customer_id ON components (customer_id);
CREATE INDEX idx_components_status ON components (status);

CREATE TABLE drawing_dimensions (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  component_id      BIGINT NOT NULL REFERENCES components(id),
  dimension_code    VARCHAR(50) NOT NULL,
  dimension_type    VARCHAR(30) NOT NULL,
  cavity_count      INT NOT NULL DEFAULT 1,
  nominal           NUMERIC(15,6) NOT NULL,
  tolerance_min     NUMERIC(15,6) NOT NULL,
  tolerance_max     NUMERIC(15,6) NOT NULL,
  unit              VARCHAR(10) NOT NULL DEFAULT 'mm',
  version           VARCHAR(20) NOT NULL DEFAULT 'Rev1',
  effective_from    DATE NOT NULL,
  effective_to      DATE,
  notes             VARCHAR(500),
  status            VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by        BIGINT REFERENCES users(id),
  updated_at        TIMESTAMPTZ,
  updated_by        BIGINT REFERENCES users(id),
  row_version       INT NOT NULL DEFAULT 0,
  CONSTRAINT uk_drawing_dimensions UNIQUE (component_id, dimension_code, version),
  CONSTRAINT ck_drawing_tolerance CHECK (tolerance_min <= nominal AND nominal <= tolerance_max)
);
CREATE INDEX idx_drawing_dimensions_component ON drawing_dimensions (component_id, status);

INSERT INTO lines (code, name_vi, name_ja) VALUES
  ('LINE_1', 'Line 1', 'ライン 1'),
  ('LINE_2', 'Line 2', 'ライン 2'),
  ('LINE_3', 'Line 3', 'ライン 3'),
  ('LINE_4', 'Line 4', 'ライン 4'),
  ('LINE_5', 'Line 5', 'ライン 5');

# Dev setup

How to run the SMTV QC Dashboard stack locally and the gotchas that bite a fresh machine.

## Prerequisites

- **Java 21** (backend is Spring Boot 3.2.5; `pom.xml` is authoritative at Java 21)
- **Node 18+** and npm (frontend)
- **Docker** — for the dev PostgreSQL
- macOS/Linux shell (the commands below assume a POSIX shell)

## 1. Database (Docker, PostgreSQL 16)

```bash
cd docker
cp .env.example .env            # DB_NAME=smtv_qc / DB_USER=smtv / DB_PASSWORD=smtv_dev_password
docker compose -f docker-compose.dev.yml up -d
```

This starts:

| Container       | Image                 | Ports        | Notes                                  |
| --------------- | --------------------- | ------------ | -------------------------------------- |
| `smtv_pg`       | `postgres:16-alpine`  | `5432`       | Dev database (`smtv_qc`)               |
| `smtv_mailhog`  | `mailhog/mailhog`     | `1025, 8025` | SMTP sink + UI at http://localhost:8025 |

Data persists in the `pg_data` volume across restarts. Flyway migrations
(`backend/src/main/resources/db/migration`) run automatically on backend boot.

> **Port 5432 collision:** if you have a host PostgreSQL (e.g. Homebrew `postgresql@NN`) bound to
> 5432, stop it first — a host PG17 in particular risks confusing Flyway 9.22.3, which only
> officially supports up to PG15. (Flyway logs a *cosmetic* "PostgreSQL 16.x is newer than this
> version of Flyway" warning against the Docker PG16; it operates correctly — do not bump Flyway.)
>
> **Flyway checksum mismatch on boot** (`Migration checksum mismatch for migration version 45`):
> a migration was edited in place rather than added as a new version (the PH branch rewrites `V45`
> this way). With `ddl-auto: validate` the backend refuses to start. Reset the dev DB before first
> boot of such a branch — drop & recreate the schema, or `docker compose -f docker-compose.dev.yml
> down -v && up -d` to wipe the `pg_data` volume.

## 2. Backend (Spring Boot, :8080)

```bash
cd backend
SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run
```

Wait for `Started DashboardApplication` in the log. The `dev` profile points at the Docker DB
(`jdbc:postgresql://localhost:5432/smtv_qc`, user `smtv`).

- Health: http://localhost:8080/actuator/health (public)
- API docs / Swagger UI: http://localhost:8080/swagger-ui

### Seeding master data (NCC, khách hàng, mã IQC/OQC/IPQC)

`scripts/seed-data.sql` loads the initial master roster — 6 customers, 32 suppliers (NCC), and the
IQC / OQC / IPQC code whitelists — keeping the original ids. Run it **once**, after the backend has
booted at least once (so Flyway has created the schema) and **before** ETL polling ingests anything:

```bash
# from the repo root
docker exec -i smtv_pg psql -U smtv -d smtv_qc -v ON_ERROR_STOP=1 < scripts/seed-data.sql
```

- It `DELETE`s the five master tables first, then re-inserts with the exported ids. If ingested
  data already references a supplier/customer, the `DELETE` fails on its FK and the whole
  transaction rolls back — reset the DB (`docker compose -f docker/docker-compose.dev.yml down -v`)
  and seed before enabling polling.
- Keep `smtv.master-seed.enabled: false` (`application.yml`), otherwise the boot-time master seed
  claims supplier ids before this script runs.

### Populating dashboard data (dev)

Sample Excel workbooks are **no longer bundled** in the repo, so a bare `dev` boot comes up with
**empty dashboards** (login/master screens still work). To get real data, point the backend at
folders on your machine via `backend/.env` and enable polling — the ETL then ingests from there:

```
SMTV_ETL_POLLING_ENABLED=true          # overrides dev's polling-enabled:false
SMTV_IQC_ARRIVAL_FOLDER=~/Documents/QC_Sofinia/...
SMTV_IQC_MEAS_FOLDER=~/...
SMTV_OQC_... / SMTV_IPQC_... / SMTV_CLAIM_... / SMTV_MOLD_... / SMTV_PH_FOLDER=~/...
```

Each `*DevFixtureLoader` skips gracefully when its folder is absent, so partial config is fine.
Do **not** set both a fixture path and a polling folder for the same vertical (they race on the
same tree). For the full prod-style run against real shares, use `python3 scripts/run-prod.py`.

## 3. Frontend (Vite, :5173)

```bash
cd frontend
npm install
npm run dev          # dev server, proxies /api -> http://localhost:8080
# or, to test a production build:
npm run build && npm run preview
```

Open http://localhost:5173.

## Login credentials

| User        | Password      | Use                                              |
| ----------- | ------------- | ------------------------------------------------ |
| `admin`     | `admin123`    | Real seeded admin (V1 seed + V3 password fix)    |

## ĐKMT — Kiza IoT temperature/humidity ingestion

Polls the Kizai IoT API every 5 min and writes the latest `t`/`h` (temperature/humidity)
onto each `dkmt_area` row (the Block 08 wall tile). Off by default; enable with:

```
KIZA_POLLING_ENABLED=true
KIZA_BASE_URL=https://<kiza-host>
KIZA_USERNAME=<account>
KIZA_PASSWORD=<password>
# optional:
KIZA_POLL_INTERVAL_SECONDS=300
KIZA_LOOKBACK_SECONDS=3600
```

Devices are declared in application config (the single source of truth — add/remove a device
here, then restart; the app syncs `dkmt_area` rows to match):

```yaml
smtv:
  dkmt:
    kiza:
      devices:
        - { device-id: "<kiza-device-id>", name: "Tổ 1 — Nhà máy 1", code: "T1·NM1", order: 1 }
```

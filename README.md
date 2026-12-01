# SMTV QC Dashboard

Quality Control dashboard cho SMTV factory.

Backend: Spring Boot 3.2.5 (Java 21) + PostgreSQL 16 + Flyway.
Frontend: React 18 + Vite + TypeScript + Tailwind.

## Quick start

```bash
# 1. Start the dev database (PostgreSQL 16 on localhost:5432)
cd docker && cp .env.example .env && docker compose -f docker-compose.dev.yml up -d

# 2. Backend (Terminal A) — starts on :8080
cd backend && SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run

# 3. Frontend (Terminal B) — Vite dev server on :5173, proxies /api -> :8080
cd frontend && npm install && npm run dev
```

Open http://localhost:5173 and log in with `admin / admin123`. See
[docs/dev-setup.md](docs/dev-setup.md#login-credentials) for credential details.

## Docs

- Dev setup & troubleshooting: `docs/dev-setup.md`
- Deploy lên PC Windows: `docs/deploy-windows.md`
- API: live Swagger UI at http://localhost:8080/swagger-ui (auto-generated from code by springdoc)

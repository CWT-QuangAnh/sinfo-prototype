#!/usr/bin/env python3
"""Run the backend in the `prod` profile locally, loading backend/.env robustly.

Why this exists: `bash source backend/.env` breaks on `KIZA_BASE_URL=https://<host-...>`
(the `<...>` is read as a shell redirection) and on inline `# comments`. This loader
respects quotes, strips inline comments, tolerates `<...>` placeholders, exports the
result, and exec's mvnw. Run it in YOUR OWN terminal so the JVM's lifecycle is not tied
to any background-agent task:

    python3 scripts/run-prod.py

It reads SPRING_PROFILES_ACTIVE / SPRING_DATASOURCE_* / JWT_SECRET / polling folders from
backend/.env. Ctrl-C to stop. Local-only helper (not committed).
"""
import os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND = os.path.join(REPO, "backend")
ENV_FILE = os.path.join(BACKEND, ".env")


def parse_value(raw: str) -> str:
    raw = raw.strip()
    if not raw:
        return ""
    q = raw[0]
    if q in ("'", '"'):
        end = raw.find(q, 1)
        return raw[1:end] if end != -1 else raw[1:]
    for i in range(1, len(raw)):
        if raw[i] == "#" and raw[i - 1].isspace():
            raw = raw[:i]
            break
    return raw.strip()


env = dict(os.environ)
with open(ENV_FILE, encoding="utf-8") as fh:
    for line in fh:
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        key, _, rest = line.partition("=")
        key = key.strip()
        if not key or not key.replace("_", "").isalnum():
            continue
        env[key] = parse_value(rest)

print(f"[run-prod] profile={env.get('SPRING_PROFILES_ACTIVE')} "
      f"polling={env.get('SMTV_ETL_POLLING_ENABLED')} "
      f"ds={env.get('SPRING_DATASOURCE_URL')}", flush=True)

os.chdir(BACKEND)
os.execvpe("./mvnw", ["./mvnw", "spring-boot:run"], env)

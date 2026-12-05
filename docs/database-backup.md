# Backup production database (Supabase) to local

`pg_dump` is **read-only** — it opens a `READ ONLY` snapshot transaction and only
runs `SELECT`/`COPY TO`. The site keeps working during the dump. The only side
effect: a migration (`ALTER TABLE` …) started mid-dump waits until it finishes
(a few seconds at our data size).

No local Postgres install needed — `pg_dump` runs from the `postgres:17` Docker
image (client must be ≥ server version; prod is Postgres 17.x).

Dumps land in `backups/`, which is **gitignored** — they contain guest PII and
admin password hashes. Never commit or share them.

---

## 1. Get connection details

Supabase Dashboard → **Connect** → **Session pooler** (port **5432**).

> ⚠️ Do **not** use the Transaction pooler (port 6543) — `pg_dump` doesn't work through it.

You need: host (`aws-1-ap-southeast-1.pooler.supabase.com`), user
(`postgres.<project-ref>`) and the database password.

## 2. Dump

Use key=value conninfo + `PGPASSWORD` instead of a `postgresql://` URL — the
password contains `@` and `/`, which break URL parsing
(`could not translate host name …`).

```bash
cd <repo-root>
mkdir -p backups

export PGPASSWORD='<db password>'   # single quotes: special chars are safe

docker run --rm -e PGPASSWORD -v "$PWD/backups:/backups" postgres:17 \
  pg_dump "host=aws-1-ap-southeast-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.<project-ref> sslmode=require" \
    --schema=public \
    --format=custom \
    --no-owner --no-privileges \
    --file=/backups/prod-$(date +%Y%m%d-%H%M).dump
```

- `--schema=public` — app tables only (EF Core lives here). Skips Supabase
  internals (`auth`, `storage`, …) that won't restore cleanly into plain Postgres.
- `--format=custom` — compressed, supports selective restore. For a readable
  SQL file use `--format=plain --file=/backups/prod-….sql`.
- Every conninfo value needs `key=` (`host=…`), otherwise:
  `missing "=" after "…" in connection info string`.

## 3. Verify

```bash
ls -lh backups/        # 0B file = the dump failed

docker run --rm -v "$PWD/backups:/backups" postgres:17 \
  pg_restore --list /backups/prod-YYYYMMDD-HHMM.dump | grep "TABLE DATA"
```

Expected tables: `__EFMigrationsHistory`, `admin_users`, `gift_notices`,
`guestbook_entries`, `guests`, `photos`, `prewedding_photos`, `rsvps`,
`wedding_tables`.

## 4. (Optional) Restore into a local Postgres

```bash
docker run -d --name wedding-pg -e POSTGRES_PASSWORD=local -p 5433:5432 postgres:17

docker run --rm -v "$PWD/backups:/backups" postgres:17 \
  pg_restore -d "postgresql://postgres:local@host.docker.internal:5433/postgres" \
    --no-owner --no-privileges /backups/prod-YYYYMMDD-HHMM.dump
```

> ⚠️ `pg_restore` **writes**. Make sure `-d` points at the local container,
> **never** at prod. Don't use `--clean` unless you're certain of the target.

---

## Not covered

- **Photo files** — the `photos` / `prewedding_photos` tables only hold
  references; the image files live in Supabase Storage and are not in the dump.

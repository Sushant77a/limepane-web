#!/bin/sh
# Idempotent numbered SQL migration runner for TimeIsNow (timeisnow DB).
# Applies migrations/timeisnow/*.sql in lexical order, recording each version in tin_schema_migrations.
set -eu

MIG_DIR="${1:-migrations/timeisnow}"

psql -X -q -v ON_ERROR_STOP=1 -h "$PG_HOST" -U "$PG_USER" -d "$TIN_DB" <<'SQL'
CREATE TABLE IF NOT EXISTS tin_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
SQL

if [ ! -d "$MIG_DIR" ]; then
  exit 0
fi

for file in "$MIG_DIR"/*.sql; do
  [ -f "$file" ] || continue
  ver="$(basename "$file" .sql)"
  applied="$(psql -X -q -t -A -h "$PG_HOST" -U "$PG_USER" -d "$TIN_DB" \
    -c "SELECT 1 FROM tin_schema_migrations WHERE version = '$ver';")"
  if [ "$applied" = "1" ]; then
    continue
  fi
  echo "[tin-migrate] Applying $ver ..."
  psql -X -v ON_ERROR_STOP=1 -h "$PG_HOST" -U "$PG_USER" -d "$TIN_DB" -f "$file"
  psql -X -q -v ON_ERROR_STOP=1 -h "$PG_HOST" -U "$PG_USER" -d "$TIN_DB" \
    -c "INSERT INTO tin_schema_migrations (version) VALUES ('$ver') ON CONFLICT DO NOTHING;"
done

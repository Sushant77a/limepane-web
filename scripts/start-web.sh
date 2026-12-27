#!/bin/sh
set -eu

export PGPASSWORD="$PG_PASSWORD"
psql -X -v ON_ERROR_STOP=1 -h "$PG_HOST" -U "$PG_USER" -d "$PG_DB" -f scripts/notes_schema.sql
psql -X -v ON_ERROR_STOP=1 -h "$PG_HOST" -U "$PG_USER" -d "$TIN_DB" -f tin_schema.sql
sh scripts/run-tin-migrations.sh migrations/timeisnow
unset PGPASSWORD

exec dotnet "$AUTH_API_DLL"

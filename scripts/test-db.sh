#!/usr/bin/env bash
# Aplica migraciones sobre una BD PostgreSQL 16 local (con stub de auth) y ejecuta las pruebas SQL.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/../supabase"
DB=${TEST_DB:-acsc_test}
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
(cat tests/auth_stub.sql; cat migrations/*.sql) | psql -q -v ON_ERROR_STOP=1 -d "$DB" >/dev/null
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/flow_test.sql

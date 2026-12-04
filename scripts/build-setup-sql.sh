#!/usr/bin/env bash
# Une todas las migraciones en supabase/setup/instalar_todo.sql para pegarlo una sola vez
# en el SQL Editor de Supabase (instalación nueva). No editar el archivo generado.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p supabase/setup
out=supabase/setup/instalar_todo.sql
{
  echo "-- AMERICORP SMART CONTROL — instalación completa de la base de datos"
  echo "-- Generado por scripts/build-setup-sql.sh. Ejecutar UNA sola vez en un proyecto Supabase NUEVO."
  echo "-- Para actualizaciones posteriores use solo las migraciones nuevas."
  echo "-- Cada migración va en su propia transacción (un valor nuevo de enum no puede usarse en la misma)."
  for f in supabase/migrations/*.sql; do echo; echo "-- ===== $(basename "$f") ====="; echo "begin;"; cat "$f"; echo; echo "commit;"; done
} > "$out"
echo "Generado $out"

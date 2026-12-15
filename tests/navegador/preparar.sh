#!/usr/bin/env bash
# Deja listo lo que usan las pruebas del navegador:
#   1. la base de pruebas con los datos ficticios de las pruebas de aceptación y unas metas de muestra;
#   2. una tesorería recién instalada, sin nada registrado, para probar el primer día;
#   3. lo que ve cada rol en cada una (tests/navegador/fixtures/, que no se sube al repositorio).
# Uso: PGHOST=... PGUSER=... PGPASSWORD=... tests/navegador/preparar.sh
set -euo pipefail
export PGTZ=America/Santiago
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
cd "$(dirname "$0")/../.."
q() { psql -X -v ON_ERROR_STOP=1 -q "$@"; }

tests/correr.sh > /dev/null
q -d prueba_tesoreria -f tests/navegador/muestra.sql > /dev/null
python3 tests/navegador/exportar.py prueba_tesoreria

q -d postgres -c "drop database if exists prueba_recien" -c "create database prueba_recien"
q -d prueba_recien -f tests/supabase-stub.sql
q -d prueba_recien -f supabase/schema.sql > /dev/null
q -d prueba_recien -f tests/navegador/recien.sql > /dev/null
python3 tests/navegador/exportar.py prueba_recien recien=12121212-1212-1212-1212-121212121212

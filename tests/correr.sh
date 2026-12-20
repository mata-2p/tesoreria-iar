#!/usr/bin/env bash
# Corre todas las pruebas de aceptación contra un Postgres limpio.
# Uso: PGHOST=... PGUSER=... PGPASSWORD=... tests/correr.sh
# Necesita psql, pg_dump y pg_restore de la misma versión mayor que el servidor.
set -euo pipefail
# current_date de las pruebas debe ser la fecha de Chile, igual que _hoy() en la base.
export PGTZ=America/Santiago
cd "$(dirname "$0")/.."
BD=${BD:-prueba_tesoreria}
REST=${BD}_restaurada
OUT=$(mktemp -d)
q() { psql -X -v ON_ERROR_STOP=1 -q "$@"; }

echo "== Revisar que todo UPDATE/DELETE tenga WHERE (Supabase usa pg_safeupdate)"
python3 tests/sin-update-masivo.py supabase/schema.sql
echo "== Instalar esquema (dos veces: debe ser repetible)"
q -d postgres -c "drop database if exists $BD" -c "drop database if exists $REST" -c "create database $BD"
q -d "$BD" -f tests/supabase-stub.sql
q -d "$BD" -f supabase/schema.sql >/dev/null 2>&1 || q -d "$BD" -f supabase/schema.sql
q -d "$BD" -f supabase/schema.sql >/dev/null

echo "== Pruebas 1 a 8, 10 a 12 y reglas de control"
psql -X -q -d "$BD" -f tests/aceptacion.sql > "$OUT/aceptacion.txt" 2>&1 || true
grep -E '^(ok|FAIL|psql)' "$OUT/aceptacion.txt" | cut -c1-160
if grep -qE '^(FAIL|psql:.*ERROR)' "$OUT/aceptacion.txt"; then echo "Una regla dejó de cumplirse"; exit 1; fi
n=$(grep -c '^ok' "$OUT/aceptacion.txt"); echo "Reglas verificadas: $n"
test "$n" -ge 95

echo "== Endurecimiento: funciones expuestas, validaciones de formato, límites y enlaces"
psql -X -q -d "$BD" -f tests/endurecimiento.sql > "$OUT/endurecimiento.txt" 2>&1 || true
grep -E '^(ok|FAIL|psql)' "$OUT/endurecimiento.txt" | cut -c1-160
if grep -qE '^(FAIL|psql:.*ERROR)' "$OUT/endurecimiento.txt"; then echo "Una regla de endurecimiento dejó de cumplirse"; exit 1; fi
e=$(grep -c '^ok' "$OUT/endurecimiento.txt"); echo "Reglas de endurecimiento verificadas: $e"
test "$e" -ge 38

echo "== Nombres por partes y metas"
psql -X -q -d "$BD" -f tests/metas-y-nombres.sql > "$OUT/metas.txt" 2>&1 || true
grep -E '^(ok|FAIL|psql)' "$OUT/metas.txt" | cut -c1-160
if grep -qE '^(FAIL|psql:.*ERROR)' "$OUT/metas.txt"; then echo "Una regla de nombres o de metas dejó de cumplirse"; exit 1; fi
m=$(grep -c '^ok' "$OUT/metas.txt"); echo "Reglas de nombres y metas verificadas: $m"
test "$m" -ge 55

echo "== Consentimiento de la propia persona en la app"
psql -X -q -d "$BD" -f tests/consentimiento.sql > "$OUT/consentimiento.txt" 2>&1 || true
grep -E '^(ok|FAIL|psql)' "$OUT/consentimiento.txt" | cut -c1-160
if grep -qE '^(FAIL|psql:.*ERROR)' "$OUT/consentimiento.txt"; then echo "Una regla del consentimiento dejó de cumplirse"; exit 1; fi
k=$(grep -c '^ok' "$OUT/consentimiento.txt"); echo "Reglas del consentimiento verificadas: $k"
test "$k" -ge 23

echo "== Intentos de ataque: sin sesión, sin estar en Personas, aportante y tesorero fuera de sus funciones"
psql -X -q -d "$BD" -f tests/ataques.sql > "$OUT/ataques.txt" 2>&1 || true
grep -E '^(ok|FAIL|psql)' "$OUT/ataques.txt" | cut -c1-160
if grep -qE '^(FAIL|psql:.*ERROR)' "$OUT/ataques.txt"; then echo "Un ataque pasó"; exit 1; fi
a=$(grep -c '^ok' "$OUT/ataques.txt"); echo "Ataques rechazados: $a"
test "$a" -ge 30

echo "== Estatuto: deudas con acuerdo de asamblea y giros de la cuenta de la iglesia con el presidente"
psql -X -q -d "$BD" -f tests/estatuto.sql > "$OUT/estatuto.txt" 2>&1 || true
grep -E '^(ok|FAIL|psql)' "$OUT/estatuto.txt" | cut -c1-160
if grep -qE '^(FAIL|psql:.*ERROR)' "$OUT/estatuto.txt"; then echo "Una regla del estatuto dejó de cumplirse"; exit 1; fi
g=$(grep -c '^ok' "$OUT/estatuto.txt"); echo "Reglas del estatuto verificadas: $g"
test "$g" -ge 40

COMO_REVISORA="set role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"77777777-7777-7777-7777-777777777777\",\"email\":\"revisora@ejemplo.cl\"}', false);"

echo "== Prueba 9: sumar en una planilla la exportación de un fondo"
psql -X -q -d "$BD" -c "$COMO_REVISORA" -c "\copy (select f.nombre as fondo, a.fecha, a.folio, a.importe from v_asientos a join fondos f on f.id = a.fondo_id order by a.fecha, a.folio) to '$OUT/asientos.csv' csv header" >/dev/null
for fondo in "General" "Compra del templo" "Programas radiales"; do
  planilla=$(awk -F, -v f="$fondo" 'NR>1 && $1==f && $2<="2026-11-30" {s+=$4} END {printf "%d", s}' "$OUT/asientos.csv")
  sistema=$(psql -X -At -d "$BD" -c "select (f->>'final') from cierres c, jsonb_array_elements(c.resumen->'fondos') f where c.periodo='2026-11' and f->>'fondo'='$fondo'")
  echo "  $fondo al cierre de noviembre: planilla $planilla, sistema $sistema"
  test "$planilla" = "$sistema"
done
echo "ok   P9 la suma de la exportación da el saldo que muestra el sistema"

echo "== Prueba 13: restaurar el respaldo en un equipo limpio"
pg_dump -Fc -n public -d "$BD" -f "$OUT/respaldo.dump"
q -d postgres -c "create database $REST"
q -d "$REST" -f tests/supabase-stub.sql
q -d "$REST" -c "create extension if not exists pgcrypto with schema extensions"
pg_restore --no-owner -d "$REST" "$OUT/respaldo.dump" 2>"$OUT/restore.err" || true
# Se toleran: el esquema public que ya crea el stub, y el SET transaction_timeout que agrega un pg_dump más nuevo que el servidor.
if grep -i 'error:' "$OUT/restore.err" | grep -vE 'schema "public" already exists|unrecognized configuration parameter "transaction_timeout"'; then echo "FAIL errores al restaurar"; exit 1; fi
for t in movimientos recibos conteos bitacora adjuntos cierres personas; do
  a=$(psql -X -At -d "$BD" -c "select count(*) from $t"); b=$(psql -X -At -d "$REST" -c "select count(*) from $t")
  test "$a" = "$b" || { echo "FAIL $t: $a vs $b"; exit 1; }
done
problemas=$(psql -X -At -d "$REST" -c "$COMO_REVISORA" -c "select count(*) from verificar_integridad()" | tail -1)
test "$problemas" = "0" || { echo "FAIL la base restaurada no pasa la verificación"; exit 1; }
sello=$(psql -X -At -d "$REST" -c "$COMO_REVISORA" -c "select verificar_sello('2026-11')->>'coincide'" | tail -1)
test "$sello" = "true"
echo "ok   P13 la base restaurada tiene los mismos registros, la bitácora intacta y el sello del cierre coincide"
echo "Todas las pruebas pasaron."

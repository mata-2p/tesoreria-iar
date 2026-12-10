#!/bin/sh
# Genera web/config.js desde variables de entorno al publicar (Cloudflare Pages u otro).
# Así el repositorio público no contiene la dirección del proyecto Supabase.
set -eu
: "${SUPABASE_URL:?Falta la variable SUPABASE_URL}"
: "${SUPABASE_ANON_KEY:?Falta la variable SUPABASE_ANON_KEY}"
case "$SUPABASE_URL" in https://*.supabase.co) ;; *) echo "SUPABASE_URL debe ser https://<proyecto>.supabase.co" >&2; exit 1;; esac
printf "export const SUPABASE_URL = '%s';\nexport const SUPABASE_ANON_KEY = '%s';\n" "$SUPABASE_URL" "$SUPABASE_ANON_KEY" > web/config.js
echo "config.js generado"

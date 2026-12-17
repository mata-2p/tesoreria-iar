#!/bin/sh
# Genera web/config.js desde variables de entorno al publicar (Cloudflare Pages u otro) y ajusta las cabeceras al proyecto.
# Así el repositorio público no contiene la dirección del proyecto Supabase.
#
# Obligatorias:  SUPABASE_URL, SUPABASE_ANON_KEY
# Opcionales:    IGLESIA          nombre que acompaña al logo en la pantalla de ingreso
#                PORTAL_URL       dirección https del sitio de la iglesia (muestra «Volver al sitio de la iglesia»)
#                DIRECCION_PRINCIPAL  dirección https donde vive la app (ej. https://tesoreria.iglesia.cl/). Los enlaces que se comparten la usan,
#                                 y quien abra la app en otra dirección (la antigua) envía lo pendiente y pasa a esta. Solo en producción.
#                INACTIVIDAD_MIN  minutos sin uso antes de cerrar la sesión (5 a 240; por defecto 30)
#                SEGURIDAD_CONTACTO  a dónde avisar un problema de seguridad (mailto:... o https://...). Publica /.well-known/security.txt (RFC 9116)
set -eu
: "${SUPABASE_URL:?Falta la variable SUPABASE_URL}"
: "${SUPABASE_ANON_KEY:?Falta la variable SUPABASE_ANON_KEY}"
case "$SUPABASE_URL" in https://*.supabase.co) ;; *) echo "SUPABASE_URL debe ser https://<proyecto>.supabase.co" >&2; exit 1;; esac
host=${SUPABASE_URL#https://}
case "$host" in *[!a-z0-9.-]*) echo "SUPABASE_URL tiene caracteres no permitidos" >&2; exit 1;; esac
case "$SUPABASE_ANON_KEY" in *[!A-Za-z0-9._-]*) echo "SUPABASE_ANON_KEY tiene caracteres no permitidos" >&2; exit 1;; esac

{
  printf "export const SUPABASE_URL = '%s';\nexport const SUPABASE_ANON_KEY = '%s';\n" "$SUPABASE_URL" "$SUPABASE_ANON_KEY"
  if [ -n "${IGLESIA:-}" ]; then
    case "$IGLESIA" in *[\\\'\"\<\>\`\$]*) echo "IGLESIA no puede llevar comillas, barras invertidas, < > \` ni \$" >&2; exit 1;; esac
    [ "$(printf '%s' "$IGLESIA" | wc -l)" -eq 0 ] || { echo "IGLESIA debe ir en una sola línea" >&2; exit 1; }
    printf "export const IGLESIA = '%s';\n" "$IGLESIA"
  fi
  if [ -n "${PORTAL_URL:-}" ]; then
    case "$PORTAL_URL" in https://*) ;; *) echo "PORTAL_URL debe empezar con https://" >&2; exit 1;; esac
    case "$PORTAL_URL" in *[!A-Za-z0-9:/._~%-]*) echo "PORTAL_URL tiene caracteres no permitidos" >&2; exit 1;; esac
    printf "export const PORTAL_URL = '%s';\n" "$PORTAL_URL"
  fi
  if [ -n "${DIRECCION_PRINCIPAL:-}" ]; then
    case "$DIRECCION_PRINCIPAL" in https://?*) ;; *) echo "DIRECCION_PRINCIPAL debe empezar con https://" >&2; exit 1;; esac
    case "$DIRECCION_PRINCIPAL" in *[!A-Za-z0-9:/._~-]*) echo "DIRECCION_PRINCIPAL tiene caracteres no permitidos (sin ?, # ni @)" >&2; exit 1;; esac
    printf "export const DIRECCION_PRINCIPAL = '%s';\n" "$DIRECCION_PRINCIPAL"
  fi
  if [ -n "${INACTIVIDAD_MIN:-}" ]; then
    case "$INACTIVIDAD_MIN" in *[!0-9]*) echo "INACTIVIDAD_MIN debe ser un número de minutos" >&2; exit 1;; esac
    [ "$INACTIVIDAD_MIN" -ge 5 ] && [ "$INACTIVIDAD_MIN" -le 240 ] || { echo "INACTIVIDAD_MIN debe estar entre 5 y 240" >&2; exit 1; }
    printf "export const INACTIVIDAD_MIN = %s;\n" "$INACTIVIDAD_MIN"
  fi
} > web/config.js

# La app solo puede conectarse a su propio proyecto: se reemplaza el comodín de las cabeceras por la dirección exacta.
sed "s#\*\.supabase\.co#$host#g" web/_headers > web/_headers.tmp && mv web/_headers.tmp web/_headers
grep -q "connect-src 'self' https://$host wss://$host" web/_headers || { echo "No se pudieron ajustar las cabeceras" >&2; exit 1; }
# Contacto para avisar problemas de seguridad (RFC 9116). La norma pide que venza en menos de un año: se renueva con cada publicación.
if [ -n "${SEGURIDAD_CONTACTO:-}" ]; then
  case "$SEGURIDAD_CONTACTO" in mailto:*@*.*|https://*) ;; *) echo "SEGURIDAD_CONTACTO debe empezar con mailto: o con https://" >&2; exit 1;; esac
  case "$SEGURIDAD_CONTACTO" in *[!A-Za-z0-9@:/._+~%-]*) echo "SEGURIDAD_CONTACTO tiene caracteres no permitidos" >&2; exit 1;; esac
  mkdir -p web/.well-known
  vence=$(date -u -d '+330 days' +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -v+330d +%Y-%m-%dT%H:%M:%SZ)
  printf 'Contact: %s\nExpires: %s\nPreferred-Languages: es\n' "$SEGURIDAD_CONTACTO" "$vence" > web/.well-known/security.txt
  echo "security.txt publicado (vence el $vence)"
fi
# La copia de la app para usar sin señal lleva la huella de su contenido. Cuando cambia cualquier archivo publicado, cambia sw.js:
# el navegador instala la versión nueva y borra la copia anterior. Si no hay sha256sum, queda el número escrito a mano en sw.js.
if command -v sha256sum >/dev/null 2>&1; then
  huella=$(find web -type f ! -name sw.js | LC_ALL=C sort | while IFS= read -r f; do printf '%s\n' "$f"; cat "$f"; done | sha256sum | cut -c1-12)
  sed "s/^const CACHE = '[^']*';/const CACHE = 'tesoreria-$huella';/" web/sw.js > web/sw.js.tmp && mv web/sw.js.tmp web/sw.js
  grep -q "^const CACHE = 'tesoreria-$huella';" web/sw.js || { echo "No se pudo fijar la versión de la copia sin señal" >&2; exit 1; }
  echo "copia sin señal: tesoreria-$huella"
fi
echo "config.js generado y cabeceras ajustadas a $host"

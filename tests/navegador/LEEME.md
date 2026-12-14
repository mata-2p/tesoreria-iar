# Pruebas en un navegador real

Abren la app en Chromium con un cliente de Supabase simulado y los datos ficticios de las pruebas de aceptación. No necesitan internet ni un proyecto de Supabase.

| Archivo | Qué revisa |
|---|---|
| `capturar.mjs` | Todas las pantallas y diálogos de cada rol: accesibilidad con axe-core (WCAG 2.2 AA), contenido que se sale del ancho y errores de JavaScript. Deja una captura de cada pantalla |
| `interaccion.mjs` | Lo que no se ve en una captura: validación junto al campo, montos, teclado, foco en los diálogos, cierre por inactividad, ficha de persona y metas en vivo |
| `exportar.py` | Saca de la base de pruebas lo que ve cada rol (con sus permisos) y lo deja en `fixtures/` |
| `muestra.sql` | Agrega metas de muestra a la base de pruebas |
| `cliente-simulado.js` | Reemplaza al cliente de Supabase y responde con lo exportado |

## Cómo correrlas

Hace falta un Postgres local (el mismo de `tests/correr.sh`), Node 22 y Python 3.

```sh
tests/correr.sh                                                  # deja la base prueba_tesoreria con datos ficticios
psql -X -q -d prueba_tesoreria -f tests/navegador/muestra.sql
python3 tests/navegador/exportar.py prueba_tesoreria
npm install --no-save --prefix tests playwright@1.63.0 axe-core@4.10.3
tests/node_modules/.bin/playwright install chromium
node tests/navegador/capturar.mjs web /tmp/capturas todos
node tests/navegador/interaccion.mjs web
```

Otras formas de usar `capturar.mjs`:

```sh
node tests/navegador/capturar.mjs web /tmp/c tesorero,aportante --anchos=320,360,768,1024   # otros anchos
node tests/navegador/capturar.mjs web /tmp/c tesorero --esquema=dark                         # modo oscuro
node tests/navegador/capturar.mjs web /tmp/c tesorero --csp --sin-axe                        # con la política de contenido de web/_headers
```

GitHub Actions las corre en cada cambio (trabajo `navegador` de `.github/workflows/pruebas.yml`). Si fallan, las capturas quedan adjuntas a la corrida.

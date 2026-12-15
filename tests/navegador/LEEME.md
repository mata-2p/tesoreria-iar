# Pruebas en un navegador real

Abren la app en Chromium con un cliente de Supabase simulado y los datos ficticios de las pruebas de aceptación. No necesitan internet ni un proyecto de Supabase.

| Archivo | Qué revisa |
|---|---|
| `capturar.mjs` | Todas las pantallas y diálogos de cada rol: accesibilidad con axe-core (WCAG 2.2 AA), contenido que se sale del ancho y errores de JavaScript. Deja una captura de cada pantalla |
| `interaccion.mjs` | Lo que no se ve en una captura: validación junto al campo, montos, teclado, foco en los diálogos, recorrido guiado, «Guardando…», cierre por inactividad, ficha de persona y metas en vivo |
| `experiencia.mjs` | Cada rol entra por primera vez en un teléfono y hace sus tareas de principio a fin; el primer día de una tesorería recién instalada; el Inicio de cada rol solo con el teclado ([qué exige](../../docs/verificacion-de-experiencia.md)) |
| `extremos.mjs` | Convierte los datos de prueba en datos extremos: textos al largo máximo, montos al máximo y mil movimientos |
| `preparar.sh` | Deja listo todo lo que sigue: base de pruebas, metas de muestra, tesorería recién instalada y `fixtures/` |
| `exportar.py` | Saca de una base lo que ve cada rol (con sus permisos) y lo deja en `fixtures/` |
| `muestra.sql` | Agrega metas de muestra a la base de pruebas |
| `recien.sql` | Inicializa una tesorería recién instalada, sin nada registrado |
| `cliente-simulado.js` | Reemplaza al cliente de Supabase y responde con lo exportado |

## Cómo correrlas

Hace falta un Postgres local (el mismo de `tests/correr.sh`), Node 22 y Python 3.

```sh
tests/navegador/preparar.sh                                      # bases de prueba y lo que ve cada rol
npm install --no-save --prefix tests playwright@1.63.0 axe-core@4.10.3
tests/node_modules/.bin/playwright install chromium
node tests/navegador/capturar.mjs web /tmp/capturas todos
node tests/navegador/capturar.mjs web /tmp/extremos tesorero,aportante,contador --datos=extremos --sin-axe
node tests/navegador/interaccion.mjs web
node tests/navegador/experiencia.mjs web
```

Otras formas de usar `capturar.mjs`:

```sh
node tests/navegador/capturar.mjs web /tmp/c tesorero,aportante --anchos=320,360,768,1024   # otros anchos
node tests/navegador/capturar.mjs web /tmp/c tesorero --esquema=dark                         # modo oscuro
node tests/navegador/capturar.mjs web /tmp/c tesorero --csp --sin-axe                        # con la política de contenido de web/_headers
node tests/navegador/capturar.mjs web /tmp/c recien                                          # una tesorería recién instalada
node tests/navegador/experiencia.mjs web /tmp/tareas.md --motor=webkit                       # en el motor de Safari (playwright install webkit)
```

GitHub Actions las corre en cada cambio (trabajos `navegador` y `navegador-safari` de `.github/workflows/pruebas.yml`). Si fallan, las capturas quedan adjuntas a la corrida.

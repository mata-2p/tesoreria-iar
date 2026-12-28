# Pruebas en un navegador real

Abren la app en Chromium con un cliente de Supabase simulado y los datos ficticios de las pruebas de aceptación. No necesitan internet ni un proyecto de Supabase.

| Archivo | Qué revisa |
|---|---|
| `capturar.mjs` | Todas las pantallas y diálogos de cada rol: accesibilidad con axe-core (WCAG 2.2 AA), contenido que se sale del ancho, pantallas de más de 8.000 px de alto y errores de JavaScript. Abre también lo que solo aparece al usar la pantalla: los pendientes del cierre, los filtros en el teléfono y la segunda página de cada lista. Deja una captura de cada pantalla |
| `interaccion.mjs` | Lo que no se ve en una captura: validación junto al campo, montos, teclado, foco en los diálogos, recorrido guiado, «Guardando…», cierre por inactividad, ficha de persona, metas en vivo, y las listas por páginas (buscar, filtrar, cambiar de página, imprimir, la bitácora pedida al servidor y el cierre del mes) |
| `formularios.mjs` | Todos los formularios de cada rol, en pantallas y diálogos (y los diálogos que se abren desde otro): lo escrito sigue ahí cuando la sesión se renueva al volver a la pestaña, y con Tab se pasa por cada campo y botón en orden, sin saltarse ni quedar atrapado, también con lo opcional abierto con Enter |
| `controles.mjs` | Los controles propios con el navegador en inglés: la fecha se escribe y se ve día-mes-año, el calendario (lunes primero, hoy marcado, saltos de mes y año, «Hoy», «Limpiar», teclado, fecha máxima), las listas con alto limitado y buscador sin tildes, el botón de adjuntar en español, la dirección web de la app y que todo mida lo mismo de alto. `--motor=webkit` lo corre en el motor de Safari |
| `comprobantes.mjs` | La pantalla «Subir comprobantes de la carga»: arma una carpeta como la de la tesorería anterior (nombres ficticios), revisa qué archivo calza con qué movimiento importado, filtra lo que no calza, sube con avance, salta lo ya adjunto y deja volver a intentar lo que falló. Comprueba también que una foto queda en 2.000 px, pesa menos de la mitad y se sigue leyendo |
| `cartola.mjs` | Sube un estado de cuenta con la forma del de Mercado Pago (ficticio), revisa a quién y para qué propone cada abono, emite el recibo y registra la ofrenda desde la línea, y comprueba que quedan unidos. También un archivo que no cuadra, una unión que falla y una transferencia que ya venía en el conteo |
| `invitacion.mjs` | Da un rol y revisa que pida la invitación; los motivos cuando no sale; el enlace del correo, que no se usa al abrirse; uno vencido; crear la contraseña, también si se recarga la página; y cambiarla con segundo factor |
| `copiar.mjs` | Marcar un texto y soltar el mouse fuera del diálogo, ir a otra ventana a copiar y volver, y copiar con el teclado: nada de eso lo cierra ni borra lo escrito. Un toque afuera de verdad sí lo cierra |
| `consentimiento.mjs` | El aviso de datos en el primer ingreso, como aportante y como tesorero: no se ve nada más de la app hasta responder; «No acepto» pide confirmar y queda registrado con la versión y la huella del aviso; «Acepto» deja entrar; en Mi cuenta se retira con un botón; la ficha dice qué respondió cada persona con usuario |
| `experiencia.mjs` | Cada rol entra por primera vez en un teléfono y hace sus tareas de principio a fin; el primer día de una tesorería recién instalada; el Inicio de cada rol solo con el teclado ([qué exige](../../docs/verificacion-de-experiencia.md)) |
| `extremos.mjs` | Convierte los datos de prueba en datos extremos: textos y montos al máximo, mil movimientos y cientos de filas en cada lista que crece. Con `--datos=muchos` solo multiplica las filas |
| `preparar.sh` | Deja listo todo lo que sigue: base de pruebas, metas de muestra, tesorería recién instalada y `fixtures/` |
| `exportar.py` | Saca de una base lo que ve cada rol (con sus permisos) y lo deja en `fixtures/`. Se detiene si una consulta falla; solo acepta que la base le niegue una función a un rol |
| `muestra.sql` | Agrega metas de muestra y una cartola de banco a la base de pruebas |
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
node tests/navegador/capturar.mjs web /tmp/muchos tesorero,aportante,contador --datos=muchos      # cientos de filas por lista: ninguna pantalla pasa de 8.000 px
node tests/navegador/interaccion.mjs web
node tests/navegador/formularios.mjs web
node tests/navegador/controles.mjs web /tmp/capturas/controles
node tests/navegador/comprobantes.mjs web /tmp/capturas/comprobantes
node tests/navegador/cartola.mjs web /tmp/capturas/cartola
node tests/navegador/invitacion.mjs web /tmp/capturas/invitacion
node tests/navegador/copiar.mjs web
node tests/navegador/consentimiento.mjs web /tmp/capturas/consentimiento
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

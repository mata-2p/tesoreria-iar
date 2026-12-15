# Estándares de la web que usa la app

La app no usa ningún marco ni compilación: es HTML, CSS y JavaScript que el navegador entiende tal cual. Por eso conviene apoyarse en lo que la plataforma ya resuelve. Esta tabla dice qué estándar se aplica, dónde y cómo se comprueba.

## Accesibilidad

| Estándar | Cómo se aplica | Cómo se comprueba |
|---|---|---|
| WCAG 2.2, nivel AA | Contraste, foco visible, nombres en todos los campos, errores junto al campo y anunciados, nada depende solo del color | axe-core en todas las pantallas y diálogos (`tests/navegador/capturar.mjs`) y `tests/paleta.test.mjs` |
| WAI-ARIA, patrón de diálogo modal | Foco dentro, fondo inerte, Escape, vuelta del foco al origen | `tests/navegador/interaccion.mjs` |
| WCAG 1.4.10, reflujo | Sin desplazamiento lateral desde 320 px | Capturas en 320, 360, 390, 768, 1024 y 1280 px |
| WCAG 2.5.8, tamaño del objetivo | La norma pide 24 px; la app usa 44 px o más en lo que se toca (el nivel reforzado, 2.5.5) | `tests/navegador/interaccion.mjs` |
| WCAG 2.1.1, teclado | Filas, pestañas, selector de porcentaje o monto y tablas anchas se usan sin ratón | `tests/navegador/interaccion.mjs` y regla `scrollable-region-focusable` |
| WCAG 3.2.6, ayuda consistente | El botón «Ayuda» está en el mismo lugar en todas las pantallas | `tests/navegador/experiencia.mjs` |
| WCAG 2.4.7 y 2.4.11, foco visible y sin tapar | Cada parada del tabulador muestra su marco y nada la cubre | `tests/navegador/experiencia.mjs` |
| WCAG 4.1.3, mensajes de estado | Avisos con `role="status"` o `role="alert"`; el cambio de una meta se anuncia en una zona `aria-live` | `tests/pantallas.mjs` |
| `prefers-reduced-motion`, `prefers-contrast`, `forced-colors`, `prefers-color-scheme` | Sin animación si la persona lo pidió; bordes reales en alto contraste; modo oscuro | `web/styles.css` |

## HTML

| Elemento o atributo | Dónde |
|---|---|
| `<search>` | El buscador y los filtros de cada lista larga (Libro, Recibos, Ofrendas, Personas, Bitácora…) |
| `<select>` para elegir un mes | Cierre mensual, mes de una cuota y filtros. No se usa `<input type="month">`: Firefox y Safari de escritorio lo muestran como una casilla de texto sin calendario |
| `<input type="date">`, `<select>` y `<input type="file">` con un control encima (`web/controles.js`) | Todas las fechas, listas de opciones y adjuntos. El campo original queda en el formulario (valor, validación y eventos); encima va un control en español que no depende del idioma del navegador: fecha día-mes-año con calendario, lista con alto limitado y buscador, y botón «Elegir foto o PDF». Patrones ARIA: botón con `aria-haspopup="listbox"`, `combobox` con `aria-activedescendant` para el buscador, `dialog` para el calendario |
| `role="group"` con nombre y `aria-disabled` | Los botones de página de una lista: «Anterior» y «Siguiente» no cambian de lugar, y el que no se puede usar sigue recibiendo el foco |
| `<progress>` | Avance de cada deuda y de cada meta, con su nombre |
| `<time datetime>` | Vencimientos, plazos y última revisión |
| `<details>` | «Cómo funciona», datos opcionales de un formulario, calendario de cuotas y, en el teléfono, los filtros de una lista |
| `beforeprint` y `afterprint` | Al imprimir o guardar como PDF, cada lista va completa en vez de una página |
| `<fieldset>` y `<legend>` | Grupos de cada formulario largo |
| `<datalist>` | Completar el dominio del correo |
| `autocomplete` (WHATWG) | `username`, `current-password`, `new-password` y `one-time-code` en el ingreso; `off` en la ficha de otra persona, para que el navegador no la rellene con los datos de quien usa la app |
| `inputmode`, `enterkeyhint`, `autocapitalize` | Teclado numérico en montos, de correo y de teléfono; mayúscula inicial en nombres |
| SVG en línea, `aria-hidden` y `focusable="false"` | Íconos propios: el lector de pantalla lee la palabra, no el dibujo |
| `aria-busy` | El botón que se tocó, mientras se guarda |
| `inert` | El fondo deja de responder mientras hay un diálogo o el recorrido guiado |
| `hidden` | Lo que la app oculta queda oculto aunque otra regla le ponga `display` |
| `overflow-wrap` | Una palabra más larga que su línea se corta en vez de salirse |
| `lang="es-CL"` e `Intl` | Montos, porcentajes, fechas y horas con formato de Chile y hora de Santiago |

## Seguridad del sitio

| Estándar | Cómo se aplica |
|---|---|
| Content Security Policy 3 | Parte de «nada permitido»; solo código, estilos, fuente e imágenes propios; conexión limitada al proyecto de Supabase (`web/_headers`) |
| HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP y CORP | `web/_headers` |
| RFC 9116, `security.txt` | Opcional: con la variable `SEGURIDAD_CONTACTO`, `scripts/build-config.sh` publica `/.well-known/security.txt` y lo renueva en cada publicación |
| `rel="noopener"` y `noindex` | Enlaces externos y metadatos de la página |

## App instalable y sin conexión

| Estándar | Cómo se aplica |
|---|---|
| Web App Manifest | Nombre, íconos (incluido el adaptable), colores y accesos directos |
| Service Worker y Cache API | La app abre sin señal; los datos nunca pasan por la caché |
| Page Visibility | El avance de las metas se pide solo con la pantalla a la vista |
| Web Share y Clipboard | Compartir o copiar el enlace de la página pública de metas |
| Web Crypto | Huella SHA-256 de cada archivo adjunto |

## Lo que se evaluó y no se usa todavía

- **`<dialog>` nativo.** El diálogo actual cumple el patrón de WAI-ARIA y está probado. Pasar al elemento nativo obliga a mover también los avisos a la capa superior del navegador; queda para una etapa propia.
- **Almacenamiento persistente (`navigator.storage.persist`).** En algunos navegadores muestra una pregunta de permiso que confunde más de lo que ayuda. Lo guardado sin señal vive pocos minutos.
- **Sincronización en segundo plano.** Solo existe en algunos navegadores. Lo guardado sin señal se envía al volver la conexión o al abrir la app.
- **Avisos en tiempo real por WebSocket (Supabase Realtime).** Las metas se actualizan cada 15 segundos por consulta, que se puede probar de punta a punta. El aviso instantáneo es una mejora posible; no cambia el resultado.

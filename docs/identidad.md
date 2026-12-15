# Identidad visual

La identidad parte del logo oficial de la iglesia, que es blanco y negro. No había paleta definida: la que sigue se acordó en diciembre de 2026 y sirve igual para la tesorería y para el futuro portal de la iglesia.

## Logo

Los archivos están en `web/marca/`. Son los oficiales, recortados y aligerados, sin redibujar nada.

| Archivo | Uso |
|---|---|
| `logo-isotipo-blanco.png` | Encabezado de la app (sobre azul) |
| `logo-isotipo-negro.png` | Fondos claros, cuando no hay espacio para el nombre |
| `logo-horizontal-negro.png` | Pantalla de ingreso, recibos y cierres impresos |
| `logo-horizontal-blanco.png` | Pantalla de ingreso en modo oscuro |
| `logo-vertical-negro.png`, `logo-vertical-blanco.png` | Piezas cuadradas (portal, redes) |
| `icono-*.png` | Pestaña del navegador y pantalla de inicio del teléfono (se generan con el isotipo blanco sobre el azul de marca) |

Reglas de uso:

- El logo va solo en negro o en blanco. No se colorea, no se le agrega sombra ni contorno y no se deforma.
- Deja libre a su alrededor al menos el ancho del anillo.
- Tamaño mínimo en pantalla: 32 px de alto para el isotipo y 44 px para la versión con nombre.
- Los PNG oficiales miden unos 530 px. Para imprenta o tamaños grandes conviene pedir el archivo vectorial original (AI, SVG o PDF) a quien lo diseñó.

Otra iglesia que use este sistema solo reemplaza los archivos de `web/marca/` por los suyos, con los mismos nombres.

## Colores

Todos los colores salen de las variables de `web/styles.css` (bloque `:root` para el modo claro y bloque `prefers-color-scheme:dark` para el oscuro). Cambiar la paleta es editar esos dos bloques.

| Variable | Claro | Oscuro | Para qué |
|---|---|---|---|
| `--marca` | `#0F2238` azul profundo | `#081220` | Fondo del encabezado, íconos, barra del navegador |
| `--accion` | `#17406D` | `#2A5D9A` | Botones principales |
| `--enlace` | `#17406D` | `#8FBCF5` | Enlaces, botones secundarios, pestaña elegida |
| `--tinta` | `#10151C` | `#E8EDF3` | Texto principal |
| `--tinta-2` | `#525C69` | `#9BA8B8` | Texto secundario |
| `--papel` | `#FFFFFF` | `#0C1118` | Fondo de la página |
| `--superficie` | `#F3F5F8` | `#141B25` | Tarjetas |
| `--linea` | `#D9DFE7` | `#263243` | Separadores |
| `--borde-campo` | `#7F8B9B` | `#6B7A8E` | Borde de campos y botones secundarios |
| `--ok` | `#0A7350` | `#6FDCAE` | Entradas y estados correctos |
| `--alerta` | `#B93A26` | `#FF9482` | Salidas, pendientes y errores |
| `--atencion` | `#FF6F59` coral | `#FF7F6B` | Botones de advertencia y contadores |
| `--foco` | `#1D6FD1` | `#8FC1FF` | Marco del elemento que tiene el foco del teclado |

Reglas:

- Un color nunca lleva el significado por sí solo: una salida es roja **y** lleva el signo menos; un estado es verde **y** dice «Vigente».
- El coral se reserva para llamar la atención. No se usa de adorno.
- Contraste mínimo: 4,5:1 para texto y 3:1 para bordes de campos y el marco de foco (WCAG 2.2 AA). `tests/paleta.test.mjs` lo comprueba en claro y en oscuro cada vez que cambia el código; si un color nuevo no alcanza, la prueba falla y dice cuál.

## Tipografía

Inter, en un solo archivo variable que se sirve desde el propio sitio (`web/fuentes/`, licencia SIL OFL 1.1). Títulos en peso 700 con el espaciado apenas cerrado; texto en 16 px, que además evita que el teléfono haga zoom al escribir. Los montos usan cifras de ancho fijo para que las columnas calcen.

## Íconos

Los íconos son propios y están escritos en un solo archivo, `web/iconos.js`. No se carga ninguno de otro sitio.

- **Siempre con su palabra.** Un ícono solo se adivina, y un lector de pantalla no lo lee. Por eso cada ícono va antes de su texto y se oculta a los lectores (`aria-hidden`), que leen la palabra.
- **Un mismo dibujo, un mismo significado.** Cada sección del menú y cada pantalla tiene el suyo, y es el mismo en el menú, en la segunda fila y en los botones que llevan a esa pantalla.
- **Trazo simple.** Grilla de 24, línea de 1,75 con puntas redondas, sin relleno. Toma el color del texto que acompaña, así que funciona igual en claro, en oscuro y en alto contraste.
- **Pocos.** Menú, pantallas, botones grandes de Inicio, «Ayuda» y «Salir». No se pone un ícono en cada línea.

| Dónde | Ícono |
|---|---|
| Inicio, Registrar, Libro, Control, Ajustes | casa, lápiz, libro, escudo con visto, perillas |
| Ofrendas, Recibos | billete, recibo |
| Saldos y arqueo, Deudas, Metas, Acuerdos | balanza, calendario, bandera, documento firmado |
| Por aprobar, Cierre mensual, Balance anual | visto, candado, barras |
| Revisión, Cartola, Bitácora | lupa, banco, reloj |
| Personas, Configuración, Mi cuenta, Mis aportes | personas, engranaje, persona, corazón |
| Guía, Ayuda, Salir, «Mostrarme la pantalla» | brújula, signo de pregunta, puerta, ojo |

Un ícono nuevo se dibuja en `web/iconos.js` con las mismas reglas. `tests/iconos.test.mjs` comprueba que solo tenga figuras simples, que la app no pida uno que no existe y que toda pantalla tenga el suyo; la prueba de experiencia comprueba en el navegador que ninguno quede sin su palabra.

## Listas largas

Una lista que crece con el uso se muestra de a una página, siempre en el mismo orden de arriba abajo: buscador, filtros, cuántos hay, páginas, tabla y páginas otra vez.

- **Diez filas en el teléfono y 25 en una pantalla ancha.** Si para otra página sobrarían muy pocas, van todas en una.
- **Las páginas se nombran con lo que se ve:** «11 a 20 de 812», con «Anterior» a la izquierda y «Siguiente» a la derecha. El botón que no se puede usar queda apagado en su lugar, no desaparece.
- **Buscar es escribir.** Sin botón: la tabla se actualiza un instante después de la última letra. No importan las tildes, las mayúsculas ni el orden de las palabras.
- **Filtros pocos y con nombre:** mes, estado, tipo. En el teléfono van plegados bajo «Filtros», que dice cuáles están puestos («Filtros: diciembre 2026, Egreso»).
- **Un mes se elige de una lista,** nunca de un calendario: se ve igual en todos los navegadores.
- **Si nada coincide, la lista lo dice** y ofrece «Quitar búsqueda y filtros».
- **Al imprimir va completa.**

Una lista nueva usa `lista()` de `web/app.js`; las reglas de qué fila pasa y cuál va en cada página están en `web/listas.js`.

## Forma de hablar

- Español de Chile, de tú, con frases cortas.
- Los botones dicen lo que hacen: «Contar ofrenda», «Emitir recibo», «Guardar».
- Un error dice qué pasó y qué hacer: «El monto va en pesos, sin decimales.» Ningún mensaje llega en inglés (`web/validar.js`, función `errorEnEspanol`).
- Montos como `$120.000`; fechas como `14-12-2026`; el RUT como `12.345.678-5`.

## Medidas

- Todo objetivo táctil mide al menos 44 px de alto (24 px en enlaces dentro de un texto).
- Ancho máximo del contenido: 1240 px. La app se revisa en 320, 360, 390, 768, 1024 y 1280 px.
- Esquinas: 14 px en tarjetas, 10 px en campos y botones.

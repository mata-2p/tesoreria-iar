# Reglas del proyecto para asistentes de programación

Este repositorio es **público** y la app maneja dinero y datos personales de una iglesia. Lee esto antes de cambiar algo. Vale igual para una persona que para un asistente.

## Lo que nunca se hace

- No subir datos reales, claves, la dirección del proyecto de Supabase ni respaldos. Los nombres y correos de las pruebas son ficticios.
- La app no escribe tablas. Todo cambio pasa por una función de la base que comprueba quién llama con `_actor(...)`.
- Nada se borra ni se corrige en silencio: se anula con motivo o se archiva. No agregues `delete`, ni `update` sin `where`.
- No cargar código, fuentes ni estilos de otros sitios. La política de contenido (`web/_headers`) lo impide y así debe seguir.
- No aplicar cambios en la base de producción ni publicar sin que el responsable lo pida de forma explícita.

## Cómo se cambia la base (`supabase/schema.sql`)

- Es un solo archivo que se puede ejecutar varias veces sobre una base con datos. Todo lleva `if not exists` o `create or replace`.
- Lo nuevo se agrega; nada se renombra ni se quita en el mismo cambio en que la app deja de usarlo. La app publicada debe seguir funcionando con la base nueva.
- Una función que cambia sus parámetros: `drop function if exists` de la firma anterior y parámetros nuevos con valor por defecto.
- Toda función fija `set search_path = public` y comprueba el rol de quien llama. Las internas (`_nombre`) se quitan de `authenticated` al final del archivo.
- Una tabla nueva entra en cuatro listas: bitácora, «no borrar», seguridad por fila y `verificar_integridad()`. Sus reglas llevan nombre (`ck_…`, `uq_…`).
- Un texto, un monto o una fecha nuevos entran en la lista de límites del archivo y en `LARGOS_BD` de `web/validar.js`.
- Si la app necesita el cambio, sube `version_esquema()` y `ESQUEMA_MINIMO` en `web/app.js`.
- Todo saldo o avance se calcula desde los movimientos. No se guarda un total que alguien pueda editar.

## Cómo se cambia la app (`web/`)

- Sin compilación y sin dependencias nuevas. Usa lo que el navegador ya trae (`docs/estandares.md`).
- Todo lo que venga de la base pasa por `esc()` antes de entrar al HTML.
- Las validaciones van en `web/validar.js`, sin tocar la página, con su prueba en `tests/validar.test.mjs` y con las mismas reglas que la base.
- Textos en español de Chile, cortos y sin culpar: dicen qué pasó y cómo seguir. Cada botón dice lo que hace.
- Una acción que espera a la red muestra que está en curso: el botón dice qué hace («Entrando…») con su círculo (`ocupar`, `TEXTO_OCUPADO` en `web/app.js`), y lo que se está trayendo usa `cargandoHtml()`. Nunca un texto suelto ni un botón que no cambia.
- Un formulario largo va en grupos; la ayuda va debajo de su campo; lo opcional se pliega.
- Accesibilidad WCAG 2.2 AA: nombre en cada campo, foco visible, nada depende solo del color, 44 px en lo que se toca.
- Un archivo nuevo de la app entra en `ARCHIVOS` de `web/sw.js` y en `web/_headers`. La versión de la copia sin señal la pone el script de publicación desde el contenido.
- La guía de uso está escrita en un solo lugar: `web/guia.js`. Una pantalla, un rol o un botón nuevos, o un botón que cambia de nombre, se reflejan ahí. Después ejecuta `node scripts/guia-md.mjs` para rehacer `docs/guia-de-uso.md`.
- El recorrido guiado también sale de `web/guia.js` (`RECORRIDO_INICIO`, `VISTA_PARA`, `VISTA_BOTON`). Un bloque nuevo de Inicio que la persona deba conocer lleva su `data-t` y su parada: una frase, y que ilumine el bloque completo, no solo su título.
- Los íconos son propios y están en `web/iconos.js`. Siempre van antes de su palabra; nunca solos. La única excepción es el calendario dentro de un campo de fecha, que es parte del campo y se anuncia por su nombre. Una pantalla nueva lleva su ícono.
- `hidden` oculta siempre. No escribas una regla que le ponga `display` a algo que la app oculta.
- Una lista que crece con el uso (movimientos, recibos, personas, cuotas…) se pinta con `lista()`: una página a la vez, con buscador y, si sirve, filtros. La lógica está en `web/listas.js`. Ninguna pantalla pasa de 8.000 px de alto por muchos registros que haya (`tests/navegador/capturar.mjs --datos=muchos`).
- Las fechas, listas y adjuntos se escriben como siempre (`<input type="date">`, `<select>`, `<input type="file">`): `web/controles.js` les pone encima el control en español (día-mes-año con calendario, lista con buscador, «Elegir foto o PDF»). No los reemplaces a mano ni les pongas `display`. Si un campo debe quedar nativo, ponle `data-nativo`.
- El mes se elige de una lista (`<select>`), no con `<input type="month">`: en Firefox y en Safari de escritorio ese campo es una casilla de texto sin calendario.
- `node --check archivo.js` no sirve para los archivos de la app: da por bueno un módulo con errores. La sintaxis la revisa `tests/listas.test.mjs`, que lee cada archivo como módulo.
- Un texto que escribe una persona puede traer una palabra larguísima o un monto enorme: no debe salirse del ancho (`tests/navegador/capturar.mjs --datos=extremos`).
- Los textos de la guía son para quien no sabe de tesorería: pocos pasos, frases cortas, cada paso parte por lo que la persona hace, y toda palabra del oficio está en el glosario.
- Colores, medidas y fuente salen de las variables de `web/styles.css` (`docs/identidad.md`).
- Un enlace que se comparte se arma con `baseEnlaces()` + código (`#v=`, `#e=`, `#avance`). La base guarda el código, nunca la dirección completa (`tests/listas.test.mjs`): así cambiar de dominio no rompe nada.

## Antes de dar algo por terminado

Un cambio no está listo porque «debería funcionar». Corre esto y pega el resultado:

```sh
PGHOST=localhost PGUSER=postgres tests/correr.sh                                  # base de datos
node --test tests/*.test.mjs                                                      # sintaxis de cada archivo, validaciones y listas
npm install --no-save --prefix tests jsdom@26.1.0 && node tests/pantallas.mjs     # pantallas por rol
```

Si tocaste pantallas, corre también las pruebas del navegador (`tests/navegador/LEEME.md`): accesibilidad, datos extremos, interacción y experiencia de cada rol.

Y recorre el cambio como lo haría quien llega por primera vez, en un teléfono y sin saber de tesorería: ¿entiende qué le toca?, ¿lo encuentra?, ¿puede terminarlo y salir? Es el oficio de verificación de experiencia (`docs/verificacion-de-experiencia.md`). Lo que encuentres y se pueda probar solo, déjalo como prueba. Si tocaste la base, comprueba que una base instalada con la versión anterior se actualiza sin errores y que `verificar_integridad()` no informa problemas.

Cada regla nueva lleva su prueba. Una prueba que falla no se borra ni se relaja para que pase: se corrige la causa.

## Dónde está cada cosa

| Tema | Archivo |
|---|---|
| Guía de uso por rol (se genera desde `web/guia.js`) | `docs/guia-de-uso.md` |
| Verificación de experiencia: método, resultado y normas | `docs/verificacion-de-experiencia.md` |
| Revisión del proyecto por oficio | `docs/revision-2026-12.md` |
| Puesta en marcha, actualización y respaldo | `docs/puesta-en-marcha.md` |
| Identidad visual y forma de hablar | `docs/identidad.md` |
| Estándares de la web que se usan | `docs/estandares.md` |
| Qué pide el estatuto | `docs/estatuto.md` |
| Portal de la iglesia | `docs/portal.md` |
| Datos personales y notas legales | `docs/legal.md` |
| Historial de cambios | `CAMBIOS.md` |

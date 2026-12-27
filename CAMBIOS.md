# Cambios

## Diciembre de 2026 · copiar sin que se cierre el formulario

- Al marcar un texto dentro de un formulario o una ficha y soltar el mouse afuera, el diálogo se cerraba. Ahora solo lo cierra un toque que empieza y termina afuera.
- El texto marcado ya no se pierde cuando la app actualiza sus datos.
- Prueba nueva: `tests/navegador/copiar.mjs` (también en el motor de Safari).

## Diciembre de 2026 · invitar por correo desde la app

Va en la misma versión de la base, `20261227`. Para que salgan los correos hay que instalar el envío una vez ([puesta en marcha, sección 4](docs/puesta-en-marcha.md)). Sin instalarlo, todo sigue como antes y la app dice qué falta.

- **Al dar un rol,** la app crea el usuario de la persona y le envía un correo para que cree su propia contraseña. Nadie más la conoce. En su ficha queda cuándo se envió, y se puede enviar otra.
- **El enlace del correo abre la app** y se usa al tocar un botón, no al abrirse: así no se gasta cuando Hotmail u Outlook lo revisan antes que la persona. Si venció, ahí mismo pide otro.
- **«Olvidé mi contraseña»** funciona igual. Quien tiene segundo factor escribe su código antes de cambiarla; antes el cambio fallaba.
- **Seguridad:** la clave secreta del proyecto la usa solo la función `invitar`, dentro de Supabase. Quién puede invitar, y a quién, lo decide la base con la sesión de quien pide (`preparar_invitacion`): solo un administrador, solo a personas activas con rol que aún no entran, y una vez por minuto. El registro público sigue desactivado.
- **Pruebas:** `tests/invitar.test.mjs`, `tests/navegador/invitacion.mjs` (también en el motor de Safari) y diez reglas en `tests/endurecimiento.sql` (E32 a E41).

## Diciembre de 2026 · la cartola de Mercado Pago, con quién transfirió y para qué

La base cambia: versión `20261227`. **Aplica la base antes de publicar la app.** La app publicada sigue funcionando con la base nueva.

- **Importar cartola** lee también el estado de cuenta de Mercado Pago (Excel o CSV, con los títulos en inglés): fecha, monto, quién transfirió y número de operación. Antes de importar comprueba que los movimientos expliquen el cambio de saldo que dice el propio archivo; si no cuadra, no importa nada. Una comisión queda en su propia línea. Subir dos veces el mismo período no duplica.
- **Sugerencias:** para cada abono propone de quién es (por su nombre, o por cómo se registró la vez anterior si alguien paga por otra persona), y si es cuota, aporte al templo u ofrenda. La regla es que lo del templo termina en 1, porque Mercado Pago no muestra el mensaje de la transferencia (`TERMINACION_TEMPLO` en `web/cartola.js`). El monto exacto de una cuota, sin el 1, se muestra como duda. Nada se registra solo.
- **«Emitir recibo» y «Registrar ofrenda» desde la línea:** vienen con el monto, la fecha y la cuenta del banco, que no se cambian, y al guardar queda unido a su línea. El recibo propone el mes más antiguo sin cubrir. Avisa si el conteo de esos días ya anotó transferencias a esa cuenta.
- **Privacidad:** la cartola trae el nombre de quien aporta. Ahora la ven solo quienes ven los aportes con nombre (tesorero, receptor, aprobador y comisión revisora), y sus líneas son reservadas en la bitácora, igual que los recibos. Antes la veían también el secretario y el administrador. Al retirar los datos de una persona, su nombre también sale de las líneas unidas a sus recibos.
- **Pruebas:** `tests/cartola.test.mjs`, `tests/navegador/cartola.mjs` (también en el motor de Safari) y nueve reglas en `tests/endurecimiento.sql` (E23 a E31).
- **Guía:** la tarea «Comparar con el banco» pasa a ser semanal, con los pasos nuevos.


## Diciembre de 2026 · el consentimiento se da al entrar

- Agregar a una persona ya no exige marcar su consentimiento. Si tendrá usuario, lo acepta ella misma en el aviso de datos al entrar por primera vez; si no, tesorería lo marca en su ficha cuando la persona lo autoriza. Mientras esté pendiente, no se le emiten recibos ni se le agregan compromisos, y su ficha dice «Pendiente».
- Si la persona lo aceptó en la app, nadie se lo quita editando su ficha: solo ella lo retira, desde Mi cuenta.
- La regla de la base pasa a llamarse `ck_personas_consentimiento`: un consentimiento marcado necesita su fecha.
- Pruebas K18 a K23 en `tests/consentimiento.sql`; la prueba antigua «persona sin consentimiento» se reemplazó por ellas.
- Requiere actualizar la base (`version_esquema` 20261220).
## Diciembre de 2026 · comprobantes de la carga: templo y radio

- «Subir comprobantes de la carga» ahora reconoce también: las fotos de la **segunda serie** de talonarios del templo («Recibos_templo_91_serie2_folios_346-349…»), que antes no calzaban; los **gastos de la compra del templo** de la carpeta «GASTOS CASA - IGLESIA», por su número en la planilla del templo (un número con dos movimientos va a los dos); la **venta de enseres** y la **declaración del préstamo interno**; y los **informes de aportes** de los programas radiales («3.APORTES MARZO 2024»).
- Con la carpeta real de la tesorería anterior, la simulación pasa de 738 a 796 de los 803 movimientos de la carga con su comprobante. Los 7 restantes no tienen archivo (3 cuotas anotadas sin recibo, una diferencia entre informes, la ofrenda del 24-11-2024, el pago radial de mayo de 2024 y el abono del 06-12-2026).
- Pruebas nuevas en `tests/comprobantes.test.mjs`.
## Diciembre de 2026 · el estatuto: inventario de bienes, y el respaldo compara todo

La base cambia: versión `20261219`. **Aplica la base antes de publicar la app.**

- **Art. 26 e), inventario:** pantalla nueva **Inventario** (en Libro). Cada bien lleva su número (B-00001), qué es, categoría, cantidad, dónde está, quién lo tiene, estado, cómo y cuándo llegó, su valor y el gasto del libro con que se pagó. Lo lleva el tesorero (`guardar_bien`); lo ven tesorería y la comisión revisora. Un bien no se borra: se da de baja con fecha y motivo (`dar_baja_bien`) y ya no se edita. El balance anual trae el inventario al cierre, lo que llegó en el año y las bajas con su motivo. Tabla nueva `bienes`, en la bitácora, la protección contra borrado, la seguridad por fila, la verificación de integridad y la exportación a Excel.
- **Respaldo:** la prueba diaria de restauración ya no compara siete tablas fijas: compara **todas** las tablas de la base, cada una con su cantidad de registros y una huella de su contenido (todas sus columnas). Así lo nuevo (el presidente, los acuerdos de las deudas, el inventario y lo que venga) queda comprobado sin tocar el flujo. Si falta una tabla, faltan registros o el contenido difiere, la corrida queda en rojo con el nombre de la tabla. `docs/plantillas/respaldo.yml` queda igual al flujo del repositorio privado.
- **Pruebas:** 20 reglas nuevas en `tests/estatuto.sql` (60 en total), 8 revisiones nuevas en `tests/pantallas.mjs`, y el inventario entra en las pruebas de datos extremos y de muchos registros.
- **Guía:** tarea nueva «Anotar un bien en el inventario» y dos palabras en el glosario: inventario y dar de baja.

## Diciembre de 2026 · el estatuto: deudas con acuerdo de asamblea y giros con el presidente

La base cambia: versión `20261218`. **Aplica la base antes de publicar la app**: la app nueva la necesita. Una base con datos se actualiza sin pasos a mano.

- **Art. 22 d) y e), préstamos e hipotecas:** cada deuda de tipo préstamo o hipoteca se enlaza a su acuerdo de asamblea, al crearla o después en Deudas («Enlazar acuerdo de asamblea»). Un acuerdo de directorio no sirve y, una vez enlazado, no se cambia. Mientras falte, la deuda queda en los pendientes de cada mes («Deuda sin acuerdo de asamblea»), que se resuelven enlazándolo o justificándolo. El balance anual muestra el acuerdo de cada deuda. Funciones nuevas: `enlazar_acuerdo_obligacion`; `guardar_obligacion` recibe `p_acuerdo` y `justificar` acepta una deuda.
- **Art. 26 b), giros de la cuenta de la iglesia:** en Configuración → Presidente, el administrador indica quién es, con el acuerdo de asamblea que lo eligió (`designar_presidente`). Todo egreso o retiro desde una custodia «cuenta de la iglesia» espera aprobación, sin importar el monto, y solo lo aprueba el presidente; un pago para él o su familia lo aprueba otro aprobador, con el acuerdo. Las entregas de ofrenda con acuerdo no cuentan. Una custodia con movimientos no cambia de tipo hacia o desde «cuenta de la iglesia».
- **Pruebas:** `tests/estatuto.sql` (40 reglas) y 11 revisiones nuevas en `tests/pantallas.mjs`. La hipoteca de `tests/aceptacion.sql` ahora tiene su acuerdo de asamblea.
- **Safari:** una lista cuya opción elegida es muy larga ya no ensancha la página (el `<select>` escondido bajo cada lista queda encerrado con `contain`, y la opción se corta con «…» dentro de su botón). La prueba de experiencia ahora dice qué caja se ensancha cuando algo se sale del ancho.
- **Guía:** tareas nuevas «Registrar un préstamo o una hipoteca» (tesorero) e «Indicar quién es el presidente» (administrador). `docs/estatuto.md` pasa estos dos puntos, y el balance anual, a «Lo que ya se cumple».

## Diciembre de 2026 · el dominio propio respeta lo que pide la app sobre la caché

No cambia la base de datos ni la app.

- **Guía, sección 8, paso 5 nuevo:** en Cloudflare, *Browser Cache TTL* en «Respect Existing Headers». Con el valor de fábrica (4 horas), el dominio propio hacía que los navegadores guardaran los archivos de la app 4 horas aunque `web/_headers` pide revisarlos siempre; tras publicar, se podían mezclar archivos nuevos y viejos. Ya está cambiado en iar.cl. También quedó en la lista de seguridad de la sección 9.

## Diciembre de 2026 · el respaldo sale de este repositorio público

No cambia la base de datos ni la app.

- **El respaldo diario pasa a un repositorio privado aparte.** En un repositorio público, cualquier usuario de GitHub puede descargar los archivos que dejan los flujos. El respaldo iba cifrado, pero quedaba al alcance de cualquiera para intentar abrirlo sin límite de tiempo.
- El flujo queda como plantilla en `docs/plantillas/respaldo.yml`; la guía (`docs/puesta-en-marcha.md`, sección 6) explica cómo montarlo en el repositorio privado.
- Regla nueva con su prueba: ningún flujo de este repositorio usa secretos.

## Diciembre de 2026 · la app dice qué está haciendo mientras espera

No cambia la base de datos.

- **Cada botón que espera a la red lo muestra:** un círculo que gira y una frase que dice qué pasa («Entrando…», «Verificando el código…», «Revisando el archivo…», «Revisando la carpeta…», «Subiendo el archivo…», «Importando…», «Guardando…»). Conserva su ancho para que nada salte y no acepta un segundo toque ni un segundo Enter.
- **Al entrar** ya no vuelve el formulario mientras llegan los datos: aparece «Cargando la tesorería…» con su círculo. Lo mismo en el balance, la bitácora, Mis aportes y la página pública.
- Con «reducir movimiento» activado en el teléfono o el computador, el círculo queda quieto y la frase sigue diciendo qué pasa.
- Pruebas nuevas en `interaccion.mjs`: el botón de entrar dice «Entrando…», no envía dos veces y vuelve a «Entrar» si falla; revisar una planilla dice «Revisando el archivo…»; el círculo respeta «reducir movimiento».

## Diciembre de 2026 · lo escrito no se borra al volver a la pestaña, y los formularios se llenan con el teclado

No cambia la base de datos.

- **Un formulario de la pantalla conserva lo escrito.** Al irse a otra pestaña o ventana y volver, Supabase renueva la sesión y la app trae los datos de nuevo y repinta. Antes eso borraba lo que la persona había escrito y aún no guardaba (por ejemplo, el nombre o el RUT en Configuración). Ahora se recuerda lo de cada formulario tocado, salvo contraseñas y archivos, hasta guardarlo o irse a otra pantalla.
- **Un diálogo con algo escrito tampoco se repinta solo.** Le pasaba, por ejemplo, al segundo contador mientras anotaba su conteo dentro del detalle de la ofrenda.
- Prueba nueva en `interaccion.mjs`: escribe en Configuración, simula la renovación de la sesión y revisa que nombre, RUT, fecha y casilla sigan ahí.
- Prueba nueva `formularios.mjs`, en cada rol y en todos sus formularios (pantallas, diálogos y los diálogos que se abren desde otro): llena cada campo, renueva la sesión y revisa que nada se pierda; recorre cada formulario solo con Tab, en el orden en que se ve, sin saltarse ni repetir, y también con lo opcional abierto con Enter. Corre en cada cambio.

## Diciembre de 2026 · revisión de seguridad: ataques como prueba permanente

No cambia la base de datos.

- **`tests/ataques.sql`: 30 intentos de ataque que la base debe rechazar**, y corren en cada cambio: sin sesión, con sesión pero sin estar en Personas, un aportante que busca ver o hacer más de lo suyo, y el tesorero tocando las tablas por fuera de las funciones. Si uno pasa, la revisión falla.
- La app dice en español qué hacer cuando Supabase pide volver a entrar para cambiar la contraseña («Secure password change»).
- `docs/puesta-en-marcha.md`, sección 9: lista de seguridad de cuentas, Supabase, dominio y respaldos.

## Diciembre de 2026 · dirección principal para cambiar de dominio sin perder nada

No cambia la base de datos.

- **`DIRECCION_PRINCIPAL`** (opcional, al publicar): la dirección permanente de la app. Los enlaces que se comparten (recibo verificable, metas, entregas) y el correo para recuperar la contraseña la usan, y Configuración la muestra fija.
- **Cambio de dirección sin pérdidas:** quien abra la app en otra dirección (la antigua `…pages.dev`) pasa sola a la principal con el mismo código. Si en ese teléfono quedó algo guardado sin señal o un rechazo sin resolver, primero se envía (o se avisa arriba y se pide entrar) y recién después se cambia. «Ir igual a la nueva dirección» pide confirmar. No se mueve en este computador ni en las vistas previas de Cloudflare.
- **Guía paso a paso** en `docs/puesta-en-marcha.md`, sección 8: dominio en NIC Chile a nombre de la iglesia, Cloudflare, variable y Supabase.
- Pruebas nuevas: la dirección se valida al publicar; el traslado conserva el código y espera lo pendiente (T1–T5); la base no guarda direcciones completas.

## Diciembre de 2026 · el aviso de datos cita la ley

No cambia la base de datos.

- **El aviso dice qué ley pide la autorización.** El resumen nombra la Ley 19.628: aportar a una iglesia revela la fe, un dato sensible, y la ley exige la autorización de la persona para guardarlo. El texto completo suma «Qué dice la ley»: artículo 4 (autorización expresa e informada) y artículo 10 (datos sensibles), y que la reforma, la Ley 21.719, rige desde el 15 de octubre de 2027 (fecha que fijó la Ley 21.855).
- **Enlaces al texto oficial** de ambas leyes en la Biblioteca del Congreso Nacional, en el aviso del primer ingreso y en Mi cuenta. Se abren en otra pestaña, sin entregar a bcn.cl la dirección de la app.
- **El aviso pasa a la versión `2026-12.1`**, así que se vuelve a pedir a todos en su próximo ingreso. Lo revisó una abogada en diciembre de 2026.
- Pruebas nuevas: la guía revisa los artículos, la fecha y que los enlaces vayan a bcn.cl; pantallas revisa que se abran aparte (C2b).

## Diciembre de 2026 · cada persona acepta el aviso de datos en su primer ingreso

La base cambia: versión `20261217`. **Aplica la base antes de publicar la app**: la app nueva la necesita.

- **Aviso de datos al entrar.** Quien tiene usuario y aún no responde ve primero «Tus datos en la tesorería»: qué datos se guardan, para qué, quién los ve, cuánto tiempo y sus derechos, con el texto completo desplegable. Responde con «Acepto» o «No acepto». Hasta responder no ve nada más de la app.
- **La propia persona da su consentimiento**, con un botón: es la prueba que pide la ley para un dato sensible (aportar a una iglesia revela la fe). La base guarda cada respuesta en `consentimientos`, sin poder editarla ni borrarla, con la fecha, la versión del aviso y la huella de su texto, y la anota en la bitácora.
- **«No acepto»** pide confirmar; sin aceptar, la cuenta no se puede usar. **«Retirar mi autorización»** en Mi cuenta es igual de simple. En ambos casos tesorería lo ve en la ficha de la persona («Aviso de datos en la app») para conversar y, si corresponde, retirar sus datos.
- **Si el aviso cambia** (versión nueva en `web/guia.js`), se vuelve a pedir a todos.
- Quien no tiene usuario sigue igual: tesorería registra su autorización al agregarlo.
- La guía corrige un paso: el usuario lo crea el administrador en Supabase; la persona no se registra sola.
- Pruebas nuevas: 17 de la base (`tests/consentimiento.sql`), 8 de pantallas y `tests/navegador/consentimiento.mjs`.

## Diciembre de 2026 · comprobantes de la carga inicial

No cambia la base de datos.

- **Subir comprobantes de la carga** (Configuración → Carga inicial, para tesorería). Se elige la carpeta completa de la tesorería anterior y la app une cada archivo con su movimiento importado por su folio de la carga: el mes sale de la carpeta y el número, del nombre del archivo («13) Boleta…» → `GEN-2025-06-13`); las fotos de los talonarios, del índice de fotos (`TPL-R1-0025`…); los pagos de la radio, de su mes (`RAD-2024-03-P`).
- **Primero se revisa, después se sube.** La revisión dice cuántos archivos calzan, cuántos no y por qué (Word, Excel o comprimido, sin número, fuera de una carpeta de mes), con buscador y filtro. Una foto de talonario con varios recibos se adjunta a cada uno; lo que ya estaba adjunto se salta.
- **Subida con avance**, de a tres archivos a la vez, con «Detener» y «Volver a intentar» solo lo que falló.
- **Fotos más livianas en toda la app:** desde 250 KB, el lado mayor queda en 2.000 px y se guardan en WebP (o JPEG si el navegador no escribe WebP), solo si pesan menos. Una boleta de 1 MB queda en unos 200 KB y se sigue leyendo. Los PDF van tal cual.
- El botón de adjuntar dice «Elegir carpeta» cuando se elige una carpeta.

## Diciembre de 2026 · fechas en español, listas con buscador y horas de Chile

La base cambia: versión `20261216`. La app publicada sigue funcionando con la base anterior y con la nueva.

### Fechas, listas y adjuntos que no dependen del idioma del navegador

- **Fecha día-mes-año.** Toda fecha se ve y se escribe como en Chile: `15-12-2026`. También vale `15/12/2026`, `3/2/26` o `15122026`. Una fecha que no existe (31 de febrero) se avisa al guardar, con un ejemplo de cómo escribirla.
- **Calendario en español.** La semana parte el lunes, hoy está marcado, el título del mes abre los doce meses y el del año abre doce años: se llega a marzo de 2014 en tres toques. Trae «Hoy» y «Limpiar», respeta la fecha mínima y máxima del campo y se maneja entero con el teclado (flechas, RePág y AvPág, Mayúscula para saltar un año, Escape).
- **Listas de opciones con alto limitado.** La lista se abre bajo el campo (o sobre él si no cabe), no pasa de unos 380 px y se desplaza. Desde 9 opciones trae buscador, que no distingue tildes ni mayúsculas. Se maneja con flechas, Enter, Escape y la primera letra.
- **Adjuntar en español.** «Elegir fotos o PDF» y el nombre del archivo elegido, en vez de «Choose Files».
- **Mismas medidas.** Campos, fechas y listas miden lo mismo de alto, con el mismo borde, radio y letra.
- **Entrada sin barra de arriba.** La pantalla para entrar muestra solo el logo y el formulario, centrado.
- **Ícono redondo.** La pestaña del navegador muestra el emblema en un círculo, sin el cuadrado. En iPhone y Android el teléfono le sigue dando su forma.
- **«Dirección web de la app»** (antes «Dirección pública de la app»): la ayuda dice para qué sirve y cuál se usa si queda vacía, y un botón la completa con la dirección de la pantalla.

### Horas de Chile en todas partes

- **La base trabaja en hora de Chile.** Las horas se siguen guardando como instante exacto; ahora también se leen en hora de Chile en el panel de Supabase y en cualquier consulta directa (antes, en UTC: un culto de las 13:00 aparecía a las 16:00). El sello de la bitácora no cambia.
- **La exportación a Excel** escribe las horas en hora de Chile y trae una hoja «Léeme» que lo explica. La bitácora guarda además la hora original en UTC (`ts_utc`), la que usa su sello.
- **Detalles corregidos:** la fecha de una observación y la de una anulación pendiente ya no saltan al día siguiente si se registran después de las 21:00. El índice de adjuntos exportado dice la hora de Chile.
- Pruebas nuevas: la base está en hora de Chile (E21) y ninguna función corta una hora a fecha sin pasarla a hora de Chile (E22).
## Diciembre de 2026 · respaldo de adjuntos más firme

No cambia la base de datos ni la app.

- **Si fallan los adjuntos, la base se respalda igual.** Antes, un secreto de adjuntos mal puesto hacía fallar todo el respaldo del día. Ahora la base queda guardada y el respaldo avisa en amarillo que faltaron los adjuntos.
- **El aviso dice qué secreto revisar**, sin mostrar su valor: el enlace del panel en vez de la Project URL, algo después de `.supabase.co`, o la clave pública en vez de la secreta. Los registros de Actions son públicos, así que el script tampoco escribe la dirección del proyecto ni los nombres de los archivos.
- `docs/puesta-en-marcha.md` explica la forma exacta de `SUPABASE_URL` y `SUPABASE_SERVICE_KEY`.

## Diciembre de 2026 · la app guía a quien no conoce la tesorería

No cambia la base de datos: la versión del esquema sigue siendo `20261215`. Basta publicar la app.

### La app muestra y acompaña

- **Recorrido de primera vez.** Inicio ofrece «Mostrarme la pantalla»: ilumina cada parte real de la pantalla y la explica en una frase. Toma un minuto, tiene entre 3 y 5 pasos según el rol, se maneja también con el teclado, se puede saltar y se repite desde «Ayuda». Cada pantalla tiene el suyo: «Mostrarme esta pantalla».
- **Bienvenida corta.** El rol en dos líneas y tres salidas: mostrarme la pantalla, ver mi guía, ahora no. Vuelve a salir solo si la persona recibe un rol nuevo.
- **Inicio dice qué te toca.** La tarjeta «Lo que te toca ahora» sale de los datos reales y cambia según el rol: recibir una ofrenda ya contada, aprobar lo que espera, pagar la cuota que vence, preparar el cierre. Cada línea lleva a su pantalla y ofrece «¿Cómo se hace?».
- **Tareas acompañadas.** Al hacer una tarea desde la guía, sus pasos quedan a la vista arriba del formulario o de la pantalla. Quien abre el formulario con el botón de siempre no ve nada extra: la guía no estorba a quien ya sabe.
- **Botón «Ayuda» en todas las pantallas**, siempre en el mismo lugar. Dice para qué sirve la pantalla, muestra paso a paso lo que se hace ahí y explica sus palabras. Primero lo que hace tu rol; después lo que hacen otros, diciendo quién.
- **Pantalla «Guía».** Tu rol, los otros siete, cada tarea con sus pasos, cuándo se hace y por qué importa, y un glosario de 28 palabras en simple. Cada tarea trae el botón para hacerla, solo si tu rol puede.
- **El primer día.** En una tesorería recién instalada, la bienvenida, la lista «Para dejar lista la tesorería» y «Lo que te toca ahora» dicen lo mismo: qué falta y por dónde seguir. Antes Inicio decía «Estás al día» con seis pasos pendientes.
- **Un solo lugar donde está escrita:** `web/guia.js`. De ahí salen el recorrido, la ayuda, la pantalla y el documento [docs/guia-de-uso.md](docs/guia-de-uso.md) (`node scripts/guia-md.mjs`).

### Íconos

- El menú, cada pantalla, los botones grandes de Inicio, «Ayuda» y «Salir» llevan ícono. Son propios (`web/iconos.js`), van siempre con su palabra y toman el color del texto. No se carga nada de otro sitio.
- En el teléfono el menú queda como una barra de pestañas, con el ícono arriba y la palabra debajo.

### Listas largas: por páginas, con buscador y filtros

Una lista que crece con el uso ya no alarga la pantalla. En el teléfono la Bitácora medía más de 35.000 px con 180 registros; ahora ninguna pantalla pasa de 8.000 px, haya los registros que haya.

- **Una página a la vez.** Diez filas en el teléfono y 25 en una pantalla ancha, con «Anterior», «Siguiente» y la cuenta («11 a 20 de 812») arriba y abajo. Los botones no cambian de lugar: el que no se puede usar queda apagado. Si para otra página sobrarían muy pocas filas, van todas en una.
- **Buscador** en cada lista que pasa de una página. No depende de tildes ni de mayúsculas, y busca todas las palabras en cualquier orden. Mientras se escribe se repinta solo la tabla, no la casilla: el teclado del teléfono no pierde la palabra a medias.
- **Filtros** donde sirven: mes y estado en Ofrendas y Recibos; mes, fondo, tipo y estado en el Libro; estado en las observaciones; tipo en las categorías. En el teléfono van plegados bajo «Filtros», que dice cuáles están puestos.
- **Dónde:** Libro, Ofrendas, Recibos, arqueos, Por aprobar, pendientes y meses del Cierre, Deudas y las cuotas de cada una, Personas, Acuerdos, observaciones, Cartola, categorías, «Mis aportes», los conteos del contador y la suma que hay detrás de un saldo.
- **Abre en lo que importa.** Las cuotas de una deuda abren en la página de la próxima cuota por pagar; la suma de un saldo, en la última, donde queda el saldo de hoy.
- **Bitácora.** Se pide al servidor de a una página, ya filtrada por mes, por lugar («Dónde») y por persona. La columna «Tabla» pasó a llamarse «Dónde» y usa las palabras de la tesorería («Cajas y cuentas», «Cuotas de deudas»). Si el servidor falla, lo dice y ofrece reintentar.
- **Al imprimir o guardar como PDF** cada lista va completa, con lo buscado y los filtros puestos.
- **El mes se elige de una lista** en el Cierre mensual y en los filtros. Antes era un campo de mes que en Firefox y en Safari de escritorio se ve como una casilla de texto sin calendario. La lista del Cierre dice además qué meses están cerrados.
- En Revisión, una observación larga se muestra en tres líneas; completa está en su ficha.

### Detalles que cambian

- El botón que se tocó dice «Guardando…» mientras la base responde. Un segundo toque no guarda dos veces.
- Sin pendientes, Inicio lo dice en una frase en vez de mostrar nueve filas en cero.
- Una palabra más larga que su línea se corta en vez de salirse de la pantalla, y un saldo de muchas cifras se achica.
- Lo que la app oculta queda oculto también en pantallas táctiles: había un botón del recorrido que seguía a la vista.
- Al salir, o si entra otra persona en el mismo equipo, se borra de la pantalla lo que la anterior buscó, filtró o consultó (bitácora, balance, pendientes del cierre). Antes quedaba en memoria hasta recargar la página.

### Copia para usar sin señal

- La versión de la copia sale ahora del contenido publicado: si cambia cualquier archivo de la app, el teléfono descarga todo de nuevo y borra la copia anterior. Ya no depende de acordarse de subir un número.
- La copia incluye los íconos que faltaban (el de la pestaña y el del teléfono).

### Verificación de experiencia

Se sumó un séptimo oficio a la revisión: mirar si la persona llega ([docs/verificacion-de-experiencia.md](docs/verificacion-de-experiencia.md)). Lo que se puede comprobar solo quedó como prueba:

- `tests/navegador/experiencia.mjs`: cada uno de los siete roles entra por primera vez en un teléfono y hace sus tareas de principio a fin (44 tareas). También el primer día de una tesorería recién instalada, y el Inicio de cada rol solo con el teclado.
- `tests/navegador/capturar.mjs --datos=extremos`: todas las pantallas con cada texto al largo máximo, una palabra de 35 letras, montos de once cifras y un libro de mil movimientos. Encontró tres pantallas que se salían del ancho.
- Las mismas pruebas de experiencia corren además en el motor de Safari, que es el de los iPhone.
- `tests/navegador/capturar.mjs --datos=muchos`: cada lista con cientos de filas. Falla si una pantalla o un diálogo mide más de 8.000 px: así se nota si alguien agrega una lista sin páginas.
- `tests/navegador/preparar.sh` deja lista la base de pruebas, la tesorería recién instalada y lo que ve cada rol.

### Pruebas que no estaban probando

Al revisar por qué falló la corrida en Safari aparecieron tres cosas que las pruebas daban por buenas sin mirarlas:

- **La revisión de sintaxis no revisaba.** `node --check web/app.js` responde que todo está bien aunque el archivo tenga un error, porque lo lee como programa clásico y la app es un módulo. Ahora cada archivo se lee como módulo (`tests/listas.test.mjs` y el paso de CI). El código publicado pasa la revisión nueva.
- **Faltaban datos en las pruebas del navegador.** La exportación de lo que ve cada rol fallaba en `pendientes()` y `verificar_sello()` por unas comillas, sin avisar. «Revisar pendientes» y «Recalcular sello» nunca se habían probado en un navegador. La exportación ahora se detiene ante cualquier error, toma los meses del reloj de la base y no de una fecha fija, y las dos acciones tienen su prueba.
- **La Cartola se probaba siempre vacía.** Los datos de muestra traen ahora tres líneas de banco, una conciliada.

### Otras pruebas

- `tests/guia.test.mjs` (12): la guía y el recorrido nombran los mismos roles, pantallas, bloques y botones que la app. Si alguien cambia el nombre de un botón o agrega una pantalla sin actualizar la guía, la prueba falla.
- `tests/iconos.test.mjs` (5): cada ícono es solo dibujo, la app no pide uno que no existe y toda pantalla tiene el suyo.
- `tests/sw.test.mjs` (11): la copia sin señal guarda todo lo que la app necesita, con señal entrega siempre la versión publicada, sin señal entrega la copia, borra la anterior al actualizarse y nunca guarda lo que va a la base de datos.
- `tests/listas.test.mjs` (11): qué filas pasan lo buscado y los filtros, cuáles van en cada página, y que un mes de Chile se cuenta de medianoche a medianoche de Santiago, también el día del cambio de hora.
- Pantallas por rol: de 86 a 125 comprobaciones. Navegador real: de 50 a 119 de interacción.
- La política de contenido del sitio (`web/_headers`) se prueba ahora en cada cambio, con las pantallas de dos roles.

## Diciembre de 2026 · nombres por partes, teléfono con país, deudas y metas

Versión del esquema: `20261215`. Para actualizar, sigue [la guía](docs/puesta-en-marcha.md#5-actualizar-a-una-versión-nueva): primero `supabase/schema.sql`, después la app. La app publicada antes de este cambio sigue funcionando con la base nueva.

### Personas

- Una persona se guarda con **nombres, apellido paterno y apellido materno** (este último opcional). El nombre completo se sigue armando solo y es el que muestran las listas y los recibos. Una empresa o entidad lleva un solo nombre.
- Las fichas anteriores no se separan solas, para no adivinar: al editarlas, la app propone la separación y quien edita la confirma.
- Al salir del campo, «JUAN PÉREZ» o «juan pérez» quedan como «Juan Pérez». Se aceptan guiones, apóstrofes y nombres de dos letras.
- **Teléfono con país:** se elige el país y se escribe el número sin el código. La app tolera el 0 de más, el código repetido o un número completo pegado, y lo guarda siempre en formato internacional.
- **Correo con ayuda:** mientras se escribe, el navegador ofrece completar el dominio (gmail, hotmail, outlook…). Si el dominio parece mal escrito («gmial.com», «hotmail.con»), se propone la corrección con un toque. Nunca se cambia solo.
- La lista de personas busca sin depender de las tildes, también por teléfono, y se puede ordenar por apellido.
- El formulario va en grupos (quién es, contacto, consentimiento) y pliega los datos opcionales.

### Deudas y metas

- «Obligaciones» pasa a llamarse **Deudas**. Cada deuda muestra primero cuánto falta y cuál es la próxima cuota; los datos y el calendario completo quedan plegados.
- Una deuda sin calendario de cuotas ahora acepta **abonos directos** desde la app (antes solo se podía pagar contra una cuota).
- Pantalla **Metas**: cuánto se ha pagado de una deuda o cuánto se ha reunido en un fondo, y cuánto falta.
  - El avance lo calcula la base en cada consulta desde los movimientos **vigentes** (aprobados y no anulados). Nadie lo escribe a mano.
  - Lo que espera aprobación se muestra aparte, con la barra rayada, y no suma hasta que se aprueba.
  - Quien mira elige verlo en **porcentaje o en monto**.
  - Tesorería decide quién ve cada meta: solo tesorería, también los miembros con usuario, o cualquiera con el enlace. Y si los demás ven montos o solo el porcentaje.
  - La pantalla se actualiza sola cada 15 segundos mientras está a la vista, y avisa el cambio a quien usa lector de pantalla.
  - Página pública `#avance`, sin usuario, para proyectar en una reunión. Solo muestra las metas marcadas como públicas; nunca al acreedor ni a personas.
- Inicio muestra las metas y avisa cuando el cierre de un mes está atrasado según los días que fijó el directorio (antes ese valor se guardaba y no se usaba).

### Legibilidad

- Los textos largos de cada pantalla pasan a una frase que dice para qué sirve, con el detalle plegado en «Cómo funciona».
- Ningún párrafo pasa de unas 70 letras por línea.
- Las ayudas van debajo de su campo y quedan unidas a él para el lector de pantalla. El asterisco de «obligatorio» se explica en cada formulario.
- Los formularios largos (persona, movimiento, deuda, configuración, meta) van en grupos con título.
- Cada botón dice lo que hace («Guardar ficha», «Registrar pago», «Guardar configuración»).
- En la revisión de seguridad y en el control del año, la etiqueta ya no se monta sobre el texto en el teléfono.

### Base de datos

- Columnas `nombres`, `apellido_paterno` y `apellido_materno` en `personas`, con una regla que impide que no calcen con el nombre completo.
- Tabla `metas` y funciones `guardar_meta`, `avance_metas` y `metas_publicas`. Las metas quedan en la bitácora y no se borran: se archivan.
- `verificar_integridad()` ya no toma por alteración una columna agregada después y todavía vacía. En cuanto alguien la llena por fuera del sistema, lo detecta.
- 8 límites más de largo, monto y fecha (65 en total).
- **Permisos al mínimo.** Supabase entrega por defecto todos los permisos sobre lo que se crea en `public`. El esquema ya cerraba la escritura en las tablas; ahora también quita lo que sobraba: sin sesión no queda ningún permiso sobre tablas, vistas ni secuencias, y con sesión solo se pueden leer tablas y vistas. No se podía aprovechar desde la app, pero sobraba.
- Las pruebas de la base parten de esos mismos permisos por defecto (`tests/supabase-stub.sql`), así una tabla o función nueva que quede abierta hace fallar la prueba.

### Estándares de la web

Ver [docs/estandares.md](docs/estandares.md). Lo nuevo: campo de búsqueda con su rol, barra de progreso nativa, fechas con `<time>`, compartir con la hoja del teléfono, tablas anchas que se deslizan con el teclado, colores forzados y «más contraste», `autocomplete` correcto (el navegador ya no rellena la ficha de otra persona con los datos de quien usa la app) y `security.txt` opcional.

### Pruebas

- Base de datos: de 167 a 233 reglas verificadas (`tests/metas-y-nombres.sql` y tres reglas de permisos en `tests/endurecimiento.sql`).
- Validaciones: de 14 a 21 pruebas (nombres, correo, teléfono por país).
- Pantallas por rol: de 49 a 86 comprobaciones.
- Navegador real (`tests/navegador/`): accesibilidad con axe-core, desbordes e interacción con teclado y toque.
- Antes de publicar se comprobó que actualizar una base instalada deja el mismo esquema que una instalación limpia, y que la app anterior funciona con la base nueva.

## Diciembre de 2026 · robustez, accesibilidad e identidad

Versión del esquema: `20261214`. Para actualizar, sigue [la guía](docs/puesta-en-marcha.md#5-actualizar-a-una-versión-nueva): primero `supabase/schema.sql`, después la app.

### Base de datos

- Todas las funciones fijan su `search_path` (faltaban cinco).
- Las funciones internas (`_actor`, `_exigir`, `_hoy`, `_familia`, `_vinculado`, `_mes_cerrado`, `_exigir_periodo`, `_saldo_obligacion`) ya no se pueden llamar directamente desde la app.
- Las políticas de lectura evalúan el rol una vez por consulta y no una vez por fila. Con 805 movimientos, leer el libro bajó de 3,8 ms a 0,2 ms y la bitácora de 5,0 ms a 0,3 ms.
- Índices para las claves foráneas que se usan al filtrar o unir.
- Límites de largo en 39 columnas de texto, tope de monto en 10 columnas y rango de fecha en 8, como última barrera.
- Correo y teléfono se validan y se guardan en un solo formato; el nombre se guarda sin espacios dobles; la dirección pública exige `https`.
- El enlace para confirmar una entrega vence a los 30 días.
- Solo personas habilitadas dejan su ingreso en la bitácora, una vez por minuto.
- La importación de historia rechaza, fila por fila, fechas anteriores al año 2000, montos de más de 11 cifras y textos demasiado largos.
- `balance_anual(año)`: balance general del año por fondo, para la Comisión Revisora (estatuto, arts. 26 y 30).
- `version_esquema()`: la app avisa al administrador si la base quedó en una versión anterior.

### App

- Validación en español junto a cada campo, sin depender del idioma del navegador: RUT con dígito verificador, correo, teléfono, fechas y montos. El foco va al primer campo por corregir.
- Los montos se separan en miles mientras se escriben y se muestran en palabras; un monto con decimales se rechaza (antes «1.500,50» se leía como 150.050).
- Todo error del servidor llega en español y dice qué hacer. El detalle técnico queda en la consola.
- La sesión se cierra tras 30 minutos sin uso, con aviso dos minutos antes. Lo guardado sin señal se conserva.
- Lo guardado sin señal lleva el usuario que lo anotó: otra persona en el mismo teléfono no lo registra a su nombre.
- Cerrar un diálogo por accidente ya no descarta sin preguntar lo que estaba escrito.
- Pantalla **Balance anual** (Control), imprimible, con líneas de firma.
- **Revisión de seguridad** en Configuración: registro público de usuarios, segundo factor, cuentas sin primer ingreso y versión de la base.
- Los recibos muestran el monto en palabras y, al imprimir, el logo.
- Al importar, solo se aceptan planillas Excel o CSV de hasta 5 MB.
- El índice CSV de adjuntos neutraliza las celdas que una planilla ejecutaría como fórmula.

### Accesibilidad (WCAG 2.2 AA)

- Cada pantalla tiene un título principal y los niveles de encabezado no se saltan.
- Las filas que abren un detalle se alcanzan y se activan con el teclado.
- En los diálogos el foco queda dentro, vuelve a su origen al cerrar y el fondo queda inerte.
- Los errores se anuncian como alerta y no desaparecen solos; los campos obligatorios están marcados.
- Enlace «Saltar al contenido»; todos los campos y encabezados de tabla tienen nombre.
- El borde de los campos y el marco de foco alcanzan contraste 3:1.
- Medición con axe-core en todas las pantallas y diálogos de seis roles: de 140 elementos con problemas a 0.

### Diseño e identidad

- Logo oficial en el encabezado, la pantalla de ingreso, los íconos y los impresos.
- Paleta «azul profundo» definida en variables, con modo oscuro, y una prueba que comprueba su contraste.
- Fuente Inter servida desde el propio sitio (antes se pedía a Google).
- En el teléfono caben las cinco secciones del menú sin desplazar y las pestañas de cada sección se ven todas.
- Revisado sin desbordes en 320, 360, 390, 768, 1024 y 1280 px.
- Los colores ya no dependen de `light-dark()`, que los teléfonos anteriores a 2024 no entienden.

### Seguridad del sitio

- Política de contenido más estricta: parte de «nada permitido», sin estilos ni fuentes de terceros, y la conexión queda limitada al proyecto de Supabase propio.
- Cabeceras de aislamiento entre sitios y caché larga solo para archivos con versión.
- Las acciones de GitHub quedan fijadas a un commit exacto.

### Pruebas

- Base de datos: de 132 a 167 reglas verificadas (`tests/endurecimiento.sql`).
- Nuevas: 14 pruebas de validaciones, mensajes, exportación y paleta (`tests/*.test.mjs`).
- Pantallas por rol: de 37 a 49 comprobaciones (`tests/pantallas.mjs`).

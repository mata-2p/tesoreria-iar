# Revisión del proyecto · diciembre de 2026

El proyecto visto desde siete oficios. En cada uno: qué se miró, qué se corrigió en este cambio y qué queda pendiente, con quién lo decide. Lo que depende de cómo está configurada una instalación en particular no va en este documento, que es público: se revisa dentro de la app, en **Configuración → Revisión de seguridad**.

## Ingeniería de software

**Qué se miró.** Que cada regla tenga su prueba, que los errores lleguen a la persona con una salida, y que nada quede a medio usar.

**Corregido.**

- El valor «días para cerrar el mes» se guardaba y no hacía nada. Ahora Inicio avisa cuando un cierre está atrasado.
- Una deuda sin calendario de cuotas no se podía pagar desde la app. Ahora acepta abonos directos.
- Al cambiar una opción de un formulario, el foco quedaba fuera del diálogo y las casillas marcadas se perdían. Ahora el foco vuelve al mismo campo y las casillas se conservan.
- Las pruebas en un navegador real vivían fuera del repositorio. Ahora están en `tests/navegador/` y corren en cada cambio.
- El flujo de respaldo terminaba «bien» aunque no respaldara nada por falta de sus secretos. Ahora lo dice con un aviso visible.
- La copia de la app para usar sin señal no tenía pruebas y su versión se subía a mano. Ahora tiene 11 pruebas, que encontraron dos íconos sin guardar, y la versión sale sola del contenido publicado.
- La revisión de sintaxis (`node --check web/app.js`) daba por bueno cualquier archivo, también uno con errores: Node lo lee como programa clásico y la app es un módulo. Ahora cada archivo se revisa como módulo, en las pruebas y en GitHub. El código publicado pasa la revisión nueva.
- La exportación de los datos de prueba del navegador perdía dos funciones por un error de comillas y no avisaba: «Revisar pendientes» y «Recalcular sello» nunca se habían probado en un navegador. Ahora la exportación se detiene ante cualquier error y las dos acciones tienen su prueba.
- La política de contenido del sitio se probaba a mano. Ahora corre en cada cambio.

**Pendiente.**

- `web/app.js` es un solo archivo de unas 1.500 líneas largas. Funciona y está probado, pero cuesta leerlo. Conviene partirlo por tema (registro, libro, control, ajustes) en una etapa sin cambios de comportamiento, con las pruebas actuales como red.
- Las pruebas de la base usan la fecha del día y meses fijos de 2026. Hay que revisarlas al cambiar de año. Las del navegador ya toman los meses del reloj de la base.
- La librería que lee Excel (`web/vendor/xlsx`, versión 0.18.5) tiene fallas conocidas que su autor corrigió en versiones posteriores, y esas solo se distribuyen desde su propio sitio. Mientras tanto la app acepta únicamente planillas de hasta 5 MB y solo de personas de tesorería. Conviene actualizarla bajándola de ese sitio y anotando su huella en `web/vendor/LEEME.md`.

## Diseño y experiencia de uso

**Qué se miró.** Las pantallas en el teléfono y en el computador con cada rol, con la pauta de la crítica de diseño (primera impresión, uso, jerarquía, consistencia, accesibilidad) y la de formularios.

**Lo que funciona.** Encabezado sobrio con el logo oficial, una acción principal por pantalla, saldos a la vista en Inicio, nada depende de pasar el cursor.

**Corregido.**

| Hallazgo | Gravedad | Qué se hizo |
|---|---|---|
| Párrafos largos en gris al inicio de casi todas las pantallas | Media | Una frase que dice para qué sirve la pantalla y el detalle plegado en «Cómo funciona» |
| Formulario de persona con 12 campos seguidos | Media | Tres grupos con título y los datos opcionales plegados |
| La ayuda de Configuración estaba al final, lejos del campo que explicaba | Media | Cada ayuda va debajo de su campo |
| En la tarjeta de una deuda, lo importante (cuánto falta) quedaba bajo los datos | Media | Primero cuánto falta y la próxima cuota; datos y calendario plegados |
| En el teléfono, la etiqueta «Bien / Revisar» se montaba sobre el texto | Alta | Etiqueta y texto en columnas separadas |
| Botones «Guardar» iguales en todos los formularios | Baja | Cada botón dice lo que hace |
| El asterisco de obligatorio no se explicaba | Baja | Se explica una vez por formulario |
| «Obligaciones» es una palabra de contador | Baja | La pantalla se llama «Deudas» |
| Texto corrido a todo el ancho en el computador | Baja | Máximo de unas 70 letras por línea |
| Quien llegaba nuevo no tenía por dónde empezar: no había guía por rol ni glosario | Alta | Bienvenida por rol, «Lo que te toca ahora» en Inicio, botón «Ayuda» en cada pantalla y pantalla «Guía» con los ocho roles, cada tarea paso a paso y 28 palabras en simple ([guía de uso](guia-de-uso.md)) |

| La guía era solo texto: mucho que leer antes de hacer algo | Alta | Recorrido de primera vez sobre la pantalla real, bienvenida corta y tareas acompañadas, con los pasos a la vista mientras se hacen |
| El menú era solo texto | Media | Íconos propios en el menú, las pantallas y los botones grandes, siempre con su palabra ([identidad](identidad.md#íconos)) |
| Las listas crecían sin tope: en el teléfono la Bitácora medía 35.000 px con 180 registros, y solo el Libro y Personas tenían cómo buscar | Alta | Toda lista que crece va por páginas, con buscador y filtros; la bitácora se pide al servidor de a una página ([identidad](identidad.md#listas-largas)) |
| El mes se elegía con un campo que Firefox y Safari de escritorio muestran como una casilla de texto | Alta | El mes se elige de una lista en el Cierre, en el recibo de una cuota y en los filtros |

**Pendiente.** Probar con cinco personas reales haciendo tareas (contar una ofrenda, emitir un recibo, pagar una cuota) y mirar dónde dudan. Las pautas ayudan, pero no reemplazan esa prueba.

## Arquitectura

**Qué se miró.** Que las piezas puedan cambiar por separado y que una falla de una no bote a las otras.

- **La base manda.** Las reglas viven en funciones y en la seguridad por fila; la app solo muestra y pide. Eso se mantuvo: el avance de una meta lo calcula la base, no la pantalla.
- **App y base se actualizan por separado.** La app dice qué versión de la base necesita y avisa si no la encuentra. En este cambio se comprobó en los dos sentidos: la app anterior con la base nueva, y la app nueva con la base anterior.
- **Un solo archivo de esquema, repetible.** Este fue el primer cambio que agrega columnas a una tabla con datos. Se comprobó que actualizar una base instalada deja exactamente el mismo esquema que una instalación limpia, y la regla quedó escrita en la guía de actualización.
- **Metas «en vivo» por consulta cada 15 segundos**, no por una conexión permanente. Es lo más simple que cumple, se prueba de punta a punta y no agrega una pieza que pueda fallar. Si algún día se quiere el aviso instantáneo, la pantalla ya está preparada para recibirlo.
- **Portal de la iglesia.** `metas_publicas()` se suma a las funciones que el portal puede usar sin sesión ([portal.md](portal.md)).

**Pendiente.** Decidir con el directorio el dominio propio y la etapa 1 del portal.

## Seguridad

**Qué se miró.** Lo nuevo que queda expuesto con este cambio, con la pauta de OWASP para API.

- **Una función pública más** (`metas_publicas`). Entrega solo metas que tesorería marcó como públicas; si la meta es «solo porcentaje», no entrega montos; nunca entrega acreedor, notas ni datos de personas. Hay pruebas de cada caso.
- **Quien no es de tesorería** recibe las metas por una función que filtra, no leyendo la tabla.
- **El cálculo interno** no se puede llamar desde la app.
- **Privacidad por defecto:** una meta nueva la ve solo tesorería. Publicarla es una decisión explícita y queda en la bitácora.
- **Datos de otras personas:** el navegador ya no ofrece rellenar la ficha de un tercero con los datos de quien usa la app.
- **Todo texto que viene de la base** pasa por el mismo filtro antes de entrar a la página; la política de contenido no cambió.
- **Equipo compartido:** al salir, o si entra otra persona en el mismo equipo, la página olvida lo que la anterior buscó, filtró o consultó (bitácora, balance, pendientes del cierre). Antes quedaba en memoria hasta recargar.
- **La bitácora se pide por páginas** con los mismos permisos de siempre: quien no puede ver un registro tampoco lo cuenta en el total.

**Pendiente (lo decide quien administra la instalación).** Mantener cerrado el registro público de usuarios, activar el segundo factor para quien registra o aprueba, configurar los secretos del respaldo y proteger la rama principal del repositorio para que nada se publique sin pasar las pruebas.

## Base de datos

**Qué se miró.** Integridad, índices, permisos, y que la actualización no rompa la versión que está corriendo.

- Reglas con nombre en la tabla nueva y en las columnas nuevas; el nombre completo no puede dejar de calzar con sus partes.
- **Permisos sobrantes.** Supabase entrega por defecto todos los permisos sobre lo que se crea en `public`. El esquema cerraba la escritura en las tablas, pero quedaban permisos sin uso sobre las secuencias (también sin sesión) y sobre las vistas. Las vistas respetan los permisos de quien consulta, así que no se podía escribir a través de ellas; igual se quitó todo lo que no es lectura, y tres pruebas lo vigilan.
- Las pruebas parten ahora de los mismos permisos por defecto que Supabase. Antes partían de un Postgres limpio, más cerrado que el real, y por eso no veían este punto.
- Una deuda tiene a lo más una meta activa (índice único filtrado).
- Los índices que usan las consultas nuevas ya existían; no se agregó ninguno que encarezca la escritura.
- La verificación de la bitácora distingue una columna recién agregada de una alteración.
- La actualización se probó sobre una base instalada con la versión anterior y con datos: sin errores, repetible, bitácora íntegra.
- Cada parte del cambio se aplica en una transacción: si algo falla, no queda a medias.
- Antes de aplicar el cambio se comparó la base instalada con el repositorio, objeto por objeto. Después de aplicarlo, lo mismo.

- **Claves foráneas sin índice propio, a propósito por ahora.** Son 37: las que anotan quién registró, aprobó o confirmó algo, las que apuntan a una anulación y algunas que apuntan a catálogos chicos (fondo, custodia). Un índice ahí sirve sobre todo cuando se borra o se cambia la fila apuntada, y aquí nada se borra; cada índice, en cambio, encarece cada registro. Las búsquedas frecuentes (movimientos por fondo y fecha o por persona, recibos por persona) sí tienen el suyo. Se revisa de nuevo con un año de datos reales, mirando qué consultas resultan lentas.

**Pendiente.** Hacer una vez la prueba de restauración del respaldo en un proyecto vacío ([puesta-en-marcha.md](puesta-en-marcha.md#6-respaldo-diario-y-proyecto-siempre-activo)). Un respaldo que nunca se restauró no cuenta.

## Inteligencia artificial

**Qué se miró.** Si alguna parte del sistema debería usar un modelo de lenguaje, y cómo se trabaja en el repositorio con asistentes de programación.

- **En la tesorería, hoy no.** Cada cálculo debe poder rehacerse a mano desde los movimientos, y un modelo no ofrece eso. Lo que una persona pediría a un modelo (¿hay un pago duplicado?, ¿falta un comprobante?) se resuelve mejor con reglas, que ya existen como pendientes del cierre.
- **Dónde sí podría ayudar más adelante,** siempre proponiendo y nunca decidiendo: leer una boleta fotografiada para sugerir monto, fecha y emisor, que la persona confirma. Antes hay que resolver dónde corre (una boleta lleva datos de terceros) y medir cuánto acierta con boletas reales.
- **Reglas para asistentes de programación.** Este repositorio se modifica con ayuda de asistentes. `CLAUDE.md` deja escritas las reglas que no se negocian (no escribir tablas, no borrar, no subir datos, cómo cambiar la base) y qué pruebas correr antes de dar algo por terminado. Las pruebas automáticas son el control: un cambio que rompe una regla no pasa.

## Verificación de experiencia

**Qué se miró.** Si cada rol, entrando por primera vez en un teléfono y sin saber de tesorería, entiende qué le toca, lo encuentra y lo termina. Se recorrió como cuatro personas (quien llega por primera vez, quien usa solo el teclado, quien anda distraído con el celular y quien prueba los límites) y se puntuaron las diez heurísticas de Nielsen. El método, los puntajes y las normas están en [verificacion-de-experiencia.md](verificacion-de-experiencia.md).

**Resultado.** 32 de 40 (80 %): base sólida con zonas débiles. Las 44 tareas de los siete roles se alcanzan en 3 toques o menos (4 con varios roles), con los pasos a la vista.

**Corregido.** Esta mirada encontró lo que las otras no veían, porque las pruebas partían de una tesorería con datos y de un computador:

- En una tesorería recién instalada, Inicio decía «Estás al día» con seis pasos pendientes.
- En el teléfono, un botón que la app ocultaba seguía a la vista.
- Con una palabra muy larga, tres pantallas se salían del ancho.
- «Siguiente» cambiaba de lugar entre un paso y otro del recorrido.
- Con poca señal, al guardar no pasaba nada a la vista.
- Las listas crecían sin tope. Lo delató la corrida en el motor de Safari, que no pudo capturar una pantalla de 35.000 px.

**Pendiente.** Acciones en lote para quien usa la app todos los días (adjuntar comprobantes de a uno es lento), un Inicio más corto para quien tiene varios roles, y lo que solo se ve con personas: cinco pruebas con tareas, un lector de pantalla de verdad y teléfonos reales.

## Cómo se comprobó este cambio

| Prueba | Resultado |
|---|---|
| Base de datos (`tests/correr.sh`) | 233 reglas, todas bien |
| Validaciones, mensajes, paleta, guía, íconos, listas, sintaxis y copia sin señal (`node --test tests/*.test.mjs`) | 61 de 61 |
| Pantallas por rol (`tests/pantallas.mjs`) | 125 de 125 |
| Navegador real, accesibilidad, desbordes y largo (`tests/navegador/capturar.mjs`) | 260 pantallas y diálogos con cuatro roles y una tesorería recién instalada, 0 problemas. También a 320, 360, 768 y 1.024 px de ancho (274), en modo oscuro (182) y con la política de contenido activa (112) |
| Las mismas pantallas con cientos de registros por lista (`--datos=muchos`) | 157 pantallas y diálogos, ninguna de más de 8.000 px de alto, 0 problemas |
| Las mismas pantallas con datos extremos (`--datos=extremos`) | 291 pantallas y diálogos, nada fuera del ancho y sin errores |
| Navegador real, interacción (`tests/navegador/interaccion.mjs`) | 119 de 119 |
| Experiencia de cada rol y del primer día (`tests/navegador/experiencia.mjs`) | 103 comprobaciones: 7 roles, 44 tareas y el Inicio de cada rol solo con el teclado |
| La app nueva contra una base sin actualizar | Avisa qué hacer, abre igual y no pierde lo escrito |
| Actualizar una base instalada, con datos | Mismo esquema que una instalación limpia; bitácora íntegra |
| La app anterior contra la base nueva | Sus 129 reglas de aceptación siguen pasando |

# Verificación de experiencia

Es el séptimo oficio con que se revisa el proyecto ([los otros seis](revision-2026-12.md)). No mira si el código está bien. Mira si la persona llega: si quien entra por primera vez, sin saber de tesorería ni de sistemas, entiende qué le toca, lo encuentra y lo termina.

Lo que se puede comprobar solo quedó como prueba y corre en cada cambio. Lo que no, está dicho al final.

## Cómo se hace

1. **Se nombra lo que cada rol tiene que lograr**, en una frase. Todo lo demás se recorre sobre eso.
2. **Se recorre como cuatro personas distintas**, en un teléfono de 390 px:
   - quien llega por primera vez y no conoce las palabras;
   - quien usa solo el teclado, quizás con lector de pantalla;
   - quien anda con una mano, con poca señal, y lo interrumpen;
   - quien prueba los límites: nombres larguísimos, montos enormes, listas vacías o de mil filas.
3. **Se puntúan las diez heurísticas de Nielsen** de 0 a 4. Un 4 es excelente de verdad, no «suficiente».
4. **Cada problema lleva su gravedad:** P0 impide terminar la tarea; P1 confunde en serio o incumple WCAG AA; P2 molesta, pero hay salida; P3 es pulido.
5. **Lo que se puede probar solo se convierte en prueba.** Una opinión se olvida; una prueba vuelve a fallar si alguien lo rompe.

## Lo que corre solo

| Prueba | Qué recorre |
|---|---|
| `tests/navegador/experiencia.mjs` | Cada uno de los siete roles entra por primera vez en un teléfono: lee la bienvenida, sigue el recorrido y hace cada tarea de su rol hasta tener el formulario o la pantalla delante. Después abre cada pantalla y su ayuda |
| La misma, sobre una tesorería recién instalada | El primer día de quien instala: nada registrado, seis pasos por hacer |
| `tests/navegador/capturar.mjs --datos=extremos` | Todas las pantallas y diálogos con cada texto al largo máximo que acepta la base, una palabra de 35 letras, montos de once cifras y un libro de mil movimientos |
| `tests/navegador/capturar.mjs --datos=muchos` | Todas las pantallas y diálogos con cientos de filas en cada lista que crece con el uso (mil movimientos, 600 registros de bitácora, 300 personas, una deuda de 240 cuotas). Ninguna puede medir más de 8.000 px de alto, unas diez pantallas de teléfono |
| `tests/navegador/interaccion.mjs`, listas | En un teléfono: cambiar de página con el dedo y con el teclado, buscar sin que el teclado pierda la palabra, filtros plegados, la bitácora pedida por páginas y lo que pasa si el servidor falla |
| La misma prueba de experiencia, en el motor de Safari | Lo anterior en el navegador de los iPhone, y las listas por páginas con cientos de registros |

Qué exige la prueba de experiencia a cada rol:

- La bienvenida nombra su rol y tiene 60 palabras o menos.
- El recorrido muestra entre 3 y 6 bloques que existen en su pantalla. Cada explicación tiene 28 palabras o menos, queda a la vista y no tapa lo que explica.
- El botón para seguir no cambia de lugar entre un paso y otro. En el último solo queda «Listo».
- Cada tarea de su rol se alcanza en 3 toques o menos desde cualquier pantalla (uno más si la persona tiene varios roles y elige uno en la guía).
- Al hacer la tarea, sus pasos quedan a la vista y el primer campo queda listo para escribir.
- De todo se sale con Escape o con un botón. Nada deja la pantalla bloqueada.
- Cada pantalla tiene título y una ayuda que dice para qué sirve.
- Cada sección y cada pantalla del menú lleva su ícono, y ningún ícono va sin su palabra.
- Ninguna pantalla queda en blanco, muestra un dato roto ni se sale del ancho.
- Con el tabulador, cada parada de Inicio muestra su marco de foco y nada la tapa.

## Resultado de diciembre de 2026

### Por rol

| Quién | Lo que tiene que lograr | Tareas | Pantallas | Recorrido |
|---|---|---|---|---|
| Contador de ofrenda | Contar la ofrenda de cada reunión y que otra persona la confirme | 3 | 5 | 4 paradas |
| Receptor de aportes | Entregar un recibo por cada aporte al fondo del templo | 3 | 14 | 5 |
| Tesorero (además contador y administrador) | Registrar cada entrada y cada salida con su comprobante y preparar el cierre | 16 | 17 | 5 |
| Secretario (además contador y aprobador) | Registrar gastos y dejar constancia de los acuerdos | 10 | 16 | 5 |
| Aprobador | Aprobar o rechazar lo que espera y cerrar el mes | 4 | 16 | 5 |
| Comisión revisora | Leer todo y dejar observaciones | 2 | 15 | 4 |
| Aportante | Ver sus aportes y sus recibos | 1 | 4 | 3 |
| Quien instala, el primer día | Dejar lista la tesorería | 5 | 16 | 5 |

Las 44 tareas se alcanzan en 3 toques o menos, o 4 cuando la persona tiene varios roles. Las bienvenidas tienen entre 22 y 38 palabras.

### Las diez heurísticas

| # | Heurística | Puntaje | En qué se apoya | Dónde flaquea |
|---|---|---|---|---|
| 1 | El sistema dice en qué está | 3 | Saldos en Inicio, «Lo que te toca ahora», estados con palabra, «Paso 2 de 5», «Estás haciendo…», el botón dice «Guardando…», aviso de «Sin conexión» | No se midió con una red lenta real |
| 2 | Habla como la persona | 3 | Glosario de 28 palabras, «Deudas» en vez de «Obligaciones», cada ayuda explica las palabras de su pantalla | Siguen a la vista «custodia», «arqueo», «cartola» y «bitácora» |
| 3 | Control y libertad | 3 | Escape cierra todo; «Saltar el recorrido», «Ahora no», «Ocultar los pasos»; cerrar un formulario con cambios pregunta antes | Un registro guardado no se deshace: se anula con motivo y con aprobación. Es a propósito |
| 4 | Consistencia | 3 | Mismo botón para lo mismo, un ícono por pantalla, «Ayuda» siempre en el mismo lugar | En el teléfono la segunda fila del menú ocupa dos líneas en Libro y en Control |
| 5 | Prevenir errores | 4 | El monto se lee en palabras mientras se escribe, se sugiere el correo bien escrito, no se aceptan fechas futuras, cada conteo lo hacen dos personas, y la base repite las reglas de la app | |
| 6 | Reconocer antes que recordar | 3 | Íconos con su palabra, los pasos a la vista mientras se hace la tarea, lo pendiente en Inicio | «Registrar movimiento» sigue siendo un formulario largo |
| 7 | Eficiencia para quien ya sabe | 3 | Botones grandes para lo frecuente; quien ya sabe no ve la guía; cada lista larga tiene buscador y filtros y recuerda en qué página iba | No hay acciones en lote ni atajos de teclado; los filtros se pierden al cerrar la app |
| 8 | Solo lo necesario | 3 | Una acción principal por pantalla, el detalle plegado, sin pendientes se dice en una frase | El Inicio de quien tiene tres roles es largo en el teléfono |
| 9 | Salir de un error | 3 | Cada error dice qué pasó y cómo seguir, junto al campo; lo escrito no se pierde; sin señal se guarda y se envía después | No se probó con personas qué entienden de cada mensaje |
| 10 | Ayuda | 4 | Recorrido de primera vez, ayuda en cada pantalla, tareas acompañadas, guía por rol, glosario y pasos del primer día | |

**Total: 32 de 40 (80 %).** Es una base sólida con zonas débiles. Las más claras son la eficiencia para quien usa la app todos los días y lo que solo una prueba con personas puede mostrar. El punto 7 subió de 2 a 3 al sumar buscador y filtros a todas las listas largas; antes los tenían solo el Libro y Personas.

### Lo que encontró y se corrigió

| Gravedad | Qué pasaba | Qué se hizo |
|---|---|---|
| P1 | En una tesorería recién instalada, Inicio decía «Estás al día» con 0 de 6 pasos hechos | «Lo que te toca ahora» y la bienvenida parten por dejar lista la tesorería, y el recorrido muestra los pasos |
| P1 | En el teléfono, «Saltar el recorrido» seguía a la vista en el último paso. La prueba miraba el atributo y no la pantalla | Lo oculto queda oculto en toda la app, y la prueba mide lo que se ve |
| P1 | Con una palabra de 35 letras, el resumen público, las metas públicas y el cierre se salían del ancho del teléfono. En el computador pasaba con la lista de personas | La palabra se corta, las tablas se contienen y hay una prueba con datos extremos |
| P2 | «Siguiente» cambiaba de lugar entre el primer paso y el segundo: un doble toque retrocedía | Los botones del recorrido quedan siempre en el mismo lugar |
| P2 | El recorrido iluminaba un título y tapaba lo que ese título anunciaba (contador y aportante) | Ilumina el bloque completo |
| P2 | En modo oscuro la explicación del recorrido se perdía contra el fondo | Lleva borde |
| P2 | Con poca señal, al guardar no pasaba nada a la vista | El botón dice «Guardando…» y un segundo toque no guarda dos veces |
| P2 | El menú era solo texto | Íconos propios, siempre con su palabra |
| P2 | Sin pendientes, Inicio mostraba nueve filas en cero | Una frase |
| P1 | Las listas crecían sin tope. En el teléfono la Bitácora medía 35.000 px con 180 registros, y «Cargar más» estaba arriba, lejos de donde termina la lectura. Lo encontró la corrida en el motor de Safari, que no pudo capturar una pantalla tan larga | Toda lista que crece va por páginas, con buscador y filtros. La bitácora se pide al servidor de a una página. Una prueba mide el largo de cada pantalla con cientos de registros |
| P1 | El mes del cierre se elegía con un campo que en Firefox y en Safari de escritorio es una casilla de texto: había que escribir «2026-11» a mano | El mes se elige de una lista, que además dice cuáles están cerrados |
| P2 | Al buscar en el Libro o en Personas se repintaba la pantalla completa en cada letra, casilla incluida. En un teléfono eso puede cortar la palabra que el teclado está completando | Se repinta solo la tabla, un instante después de la última letra |
| P2 | Ofrendas, Recibos, arqueos, acuerdos, observaciones y cartola no tenían cómo buscar | Buscador en todas; mes y estado donde sirven |
| P2 | Al imprimir el Libro salían solo las primeras cien filas | Al imprimir va la lista completa, con sus filtros |
| P2 | En la Bitácora la columna «Tabla» mostraba nombres de la base (`cuotas_obligacion`) y un detalle sin texto no tenía nombre para abrirlo | «Dónde», con las palabras de la tesorería; el detalle siempre tiene nombre |
| P3 | Un saldo de 14 cifras se salía en un teléfono de 320 px | La cifra se achica |
| P3 | En la lista del primer día, el círculo quedaba pegado al texto en el paso más largo | Corregido |

### Lo que queda

| Gravedad | Qué pasa | Hipótesis | Cómo se sabría |
|---|---|---|---|
| P2 | Adjuntar comprobantes es entrar a cada movimiento, uno por uno | Un botón «Siguiente sin comprobante» acorta el trabajo | Minutos para dejar en cero «Movimientos sin comprobante» |
| P2 | El Inicio de quien tiene varios roles es largo en el teléfono | Plegar «Pendientes» y «Dónde está el dinero» deja a la vista lo que toca | Tiempo hasta el primer toque útil |
| P2 | Quedan palabras del oficio a la vista | Decirlas en simple en el menú («Caja y cuentas», «Cuenta del banco») baja las dudas | Cuántas veces se abre la ayuda en esas pantallas |
| P3 | La segunda fila del menú ocupa dos líneas en el teléfono | | |
| P3 | En el teléfono cada fila de una lista ocupa seis o siete líneas, una por dato | Una fila compacta (folio y fecha, concepto, monto) deja ver el doble por pantalla | Cuántas páginas se recorren para encontrar algo |
| P3 | El detalle de un registro de la bitácora se muestra como datos de la base, no como «antes → después» | Una lista de cambios en simple la vuelve legible para la comisión revisora | Si quien revisa abre el detalle y lo entiende sin ayuda |

### Lo que esta verificación no reemplaza

- **Personas reales.** Cinco personas haciendo tareas (contar una ofrenda, emitir un recibo, pagar una cuota) mientras alguien mira dónde dudan. Ninguna pauta lo reemplaza.
- **Un lector de pantalla de verdad.** Las reglas automáticas (axe) encuentran una parte. Falta recorrer la app con VoiceOver en un iPhone y con TalkBack en Android.
- **Teléfonos reales.** Las pruebas usan los motores de Chrome y de Safari en un computador. No miden el teclado del teléfono, el brillo al sol ni el pulgar.
- **Una red lenta de verdad.** La prueba simula la demora de una llamada, no una señal que va y viene.

## Normas: qué exigen aquí y cómo se comprueba

| Norma | Qué exige en esta app | Cómo se comprueba | Estado |
|---|---|---|---|
| WCAG 2.2 AA, reglas automáticas | Contraste, nombres, roles, estructura | axe-core en todas las pantallas y diálogos, en claro y en oscuro, de 320 a 1280 px | Probado en cada cambio |
| WCAG 1.4.3 y 1.4.11, contraste | 4,5:1 en texto y 3:1 en bordes y foco | `tests/paleta.test.mjs`, en claro y en oscuro | Probado |
| WCAG 1.4.10, reflujo | Nada se sale del ancho desde 320 px | Capturas en seis anchos, también con datos extremos | Probado |
| WCAG 2.1.1 y 2.1.2, teclado | Todo se hace sin ratón y el foco nunca queda atrapado | `interaccion.mjs`: diálogos, recorrido, tablas, pestañas | Probado |
| WCAG 2.4.3, orden del foco | Orden lógico; al cerrar un diálogo, el foco vuelve a donde estaba | `interaccion.mjs` | Probado |
| WCAG 2.4.7 y 2.4.11, foco visible y sin tapar | Cada parada del tabulador muestra su marco y nada la cubre | `experiencia.mjs`: el Inicio de cada rol con el tabulador; el color del marco, en `tests/paleta.test.mjs` | Probado en Inicio |
| WCAG 2.5.8, tamaño del objetivo | 24 px; la app usa 44 px | `interaccion.mjs` | Probado |
| WCAG 3.2.6, ayuda consistente | La ayuda está en el mismo lugar en todas las pantallas | `experiencia.mjs`: cada pantalla de cada rol | Probado |
| WCAG 3.3.1 y 3.3.3, errores | El error va junto al campo y dice cómo corregir | `interaccion.mjs` y `tests/validar.test.mjs` | Probado |
| WCAG 4.1.3, mensajes de estado | Los avisos se anuncian sin mover el foco | `tests/pantallas.mjs` e `interaccion.mjs` (cada paso del recorrido, cada cambio de página y cada resultado de búsqueda se anuncian) | Probado |
| WAI-ARIA, paginación | Los botones de página forman un grupo con nombre; el que no se puede usar sigue recibiendo el foco y se anuncia apagado; al cambiar de página el foco no se pierde | `interaccion.mjs` y `tests/pantallas.mjs` | Probado |
| WAI-ARIA, diálogo modal | Foco dentro, fondo inerte, Escape | `interaccion.mjs`, también para el recorrido | Probado |
| Lector de pantalla | Que se entienda al oírlo | Ninguna prueba automática lo cubre | **Sin verificar** |
| Lenguaje claro | Frases cortas, 3 a 5 pasos por tarea, toda palabra del oficio en el glosario | `tests/guia.test.mjs` | Probado |
| Íconos | Propios, sin nada que se ejecute, nunca solos | `tests/iconos.test.mjs` y `experiencia.mjs` | Probado |
| OWASP API Security Top 10 (2023) | Cada función comprueba quién llama; nadie lee lo que no le toca; límites en todo texto y monto | `tests/aceptacion.sql` y `tests/endurecimiento.sql` (233 reglas en la base) | Probado. Sin prueba de intrusión externa |
| Content Security Policy 3 y cabeceras | Solo código, estilos, fuente e imágenes propios | Capturas con la política de `web/_headers` activa: ningún bloqueo | Probado en cada cambio |
| Copia sin señal (Service Worker) | La app abre sin señal y los movimientos nunca quedan en la caché | `tests/sw.test.mjs` | Probado |
| Integridad del registro | Nada se borra; la bitácora está encadenada; los saldos se calculan | `tests/correr.sh`, incluida la restauración de un respaldo | Probado en la base de pruebas |
| Ley 19.628, datos personales | Consentimiento con fecha y medio; cada quien ve solo lo suyo | Pruebas de la base y [legal.md](legal.md) | Probado en lo técnico. **Sin revisión de un abogado** |
| RFC 9116, `security.txt` | Dónde avisar de una falla | `scripts/build-config.sh`, opcional | Disponible |
| Rendimiento | Que no se sienta lenta | Con mil movimientos, cada lista pinta diez o 25 filas, no todas; la bitácora trae una página por consulta | **Sin medir tiempos** |
| HTML, campos de fecha | Solo controles que todos los navegadores muestran igual | El mes se elige de una lista; `tests/pantallas.mjs` comprueba que no vuelva el campo de mes | Probado |

## Cuándo se repite

- En cada cambio, sola: las pruebas de arriba corren en GitHub.
- Al agregar un rol, una pantalla o una tarea: se agregan a `web/guia.js`, y la prueba de experiencia los recorre sin tocarla.
- Antes de entregar la tesorería a una persona nueva: que alguien que no la conoce haga las tareas de su rol mientras otro mira. Lo que le cueste entra en la tabla «Lo que queda».

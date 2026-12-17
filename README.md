# Tesorería para iglesias

Sistema web gratuito para llevar la tesorería de una iglesia con trazabilidad completa: quién registró cada peso, quién lo aprobó, con qué respaldo y cuándo.

Pensado para iglesias en Chile (pesos chilenos, RUT, cartolas bancarias chilenas), pero sirve para cualquier organización sin fines de lucro.

## Qué hace

Sigue el documento «Sistema de tesorería IAR: requerimientos para pasar del papel a lo digital». Lo auditable va primero.

- **Tres fondos con saldo propio** (General, Compra del templo, Programas radiales) y traspasos entre fondos registrados como tales.
- **Custodia:** cada movimiento dice dónde quedó el dinero (caja o cuenta). Arqueos mensuales por dos personas contra el saldo calculado, y conciliación con cartola cuando exista cuenta.
- **Ofrenda por culto:** un registro por culto, también sin ofrenda. Dos contadores, cada uno con su usuario y el segundo sin ver el primer conteo; efectivo y transferencias por separado; destino (fondo general, ofrenda pastoral u ofrenda de amor). El tesorero confirma que recibió el dinero y los gastos del día van como egresos aparte.
- **Recibos del fondo del templo** con folio automático sin huecos, compromisos por persona, medio de pago, comprobante de transferencia, envío por WhatsApp o correo y código para verificarlo en línea. Funciona sin señal y sincroniza sin duplicar.
- **Egresos con respaldo y cuatro ojos:** aprobación de otra persona según topes; nadie aprueba un pago a sí mismo o a un familiar; pagos a integrantes del directorio o familiares piden el acuerdo.
- **Entregas con destinatario** (ofrenda pastoral, ofrendas de amor, predicadores): acuerdo que la respalda y confirmación de quien recibe con su usuario, firma en pantalla, foto del recibo firmado o enlace a su teléfono.
- **Deudas** (hipoteca, préstamo interno) con calendario de cuotas, pagos contra cada cuota o abonos directos, saldo calculado y aviso antes del vencimiento.
- **Metas:** cuánto se ha pagado de una deuda o reunido en un fondo y cuánto falta, en porcentaje o en monto, calculado desde los movimientos aprobados y actualizado solo. Tesorería decide si la ven los miembros o cualquiera con el enlace.
- **Cierre mensual:** lista de pendientes (sin comprobante, sin aprobación, sin confirmación); no cierra con pendientes sin justificar; lo prepara el tesorero y lo cierra un aprobador; queda un sello que se puede recalcular; resumen publicado a la congregación sin nombres.
- **Comisión revisora** con acceso de lectura permanente, bitácora, observaciones con estado e historial, verificación de huellas y exportación completa.
- **Aportantes** ven solo sus compromisos, aportes y recibos, y las metas que tesorería publica para los miembros.
- **Guía para quien no conoce la tesorería:** la primera vez, un recorrido de un minuto muestra cada parte de la pantalla; Inicio dice qué te toca según tu rol; el botón «Ayuda» explica cada pantalla; y al hacer una tarea desde la «Guía», sus pasos quedan a la vista. Menú y botones llevan íconos propios, siempre con su palabra ([guía de uso](docs/guia-de-uso.md)).
- **Personas** con nombres y apellidos por separado, teléfono con país y correo con ayuda contra errores de tipeo, siempre con su consentimiento.

## Cómo protege la información

Las reglas viven en la base de datos, no solo en la pantalla:

- La app no puede escribir en ninguna tabla: todo cambio pasa por funciones que validan rol, período y separación de funciones.
- Nada se borra. Un error se anula (con motivo y aprobación de otra persona) o se corrige con un registro nuevo que apunta al original. Los meses cerrados no cambian.
- Dos fechas en cada registro: la del hecho y la de registro, que pone el servidor. Lo ingresado fuera de plazo queda marcado.
- Bitácora encadenada con SHA-256 que también detecta cambios hechos directo en la base de datos.
- Seguridad a nivel de fila (RLS): cada rol ve lo que le corresponde. Los aportes individuales los ven solo quien los registra, los aprobadores y la comisión revisora.
- Segundo factor (TOTP) para quien registra o aprueba.
- Validación en tres capas con las mismas reglas: el formulario (en español, junto a cada campo), las funciones y, como última barrera, límites en las tablas.
- La app no carga nada de terceros (código, estilos, fuente e imágenes son propios) y solo puede conectarse a su proyecto de Supabase. La sesión se cierra sola tras 30 minutos sin uso.

## Arquitectura

| Pieza | Servicio | Costo |
|---|---|---|
| Base de datos, usuarios y archivos | [Supabase](https://supabase.com) (Postgres) | Plan gratuito |
| Sitio web (HTML, CSS y JS, sin compilar) | [Cloudflare Pages](https://pages.cloudflare.com) | Plan gratuito |
| Pruebas automáticas | GitHub Actions | Gratis en repos públicos |
| Respaldo diario cifrado | GitHub Actions en un repositorio privado aparte | Dentro de los minutos gratis |

```
supabase/schema.sql      Esquema completo: tablas, reglas, funciones y bitácora
web/                     La aplicación (index.html, app.js, validar.js, styles.css)
web/marca, web/fuentes   Logo, íconos y fuente, servidos desde el propio sitio
scripts/build-config.sh  Genera web/config.js y ajusta las cabeceras al publicar
tests/                   Pruebas contra un Postgres real, de las validaciones, de la paleta y de las pantallas
tests/navegador/         Pruebas en un navegador real: accesibilidad, datos extremos, interacción y experiencia de cada rol
docs/                    Guía de uso, puesta en marcha, identidad visual, estándares, estatuto, portal y notas legales
CLAUDE.md                Reglas del proyecto para quien lo modifique con un asistente de programación
```

Este repositorio no contiene datos, claves ni la dirección del proyecto Supabase: se configuran como variables de entorno en Cloudflare y como secretos en GitHub.

## Puesta en marcha

Sigue la [guía paso a paso](docs/puesta-en-marcha.md). Toma unos 30 minutos y no requiere programar.

## Pruebas

Cada cambio corre en GitHub Actions las 13 pruebas de aceptación del documento de requerimientos y más de 200 reglas de control y de endurecimiento contra un Postgres limpio: cambiar un monto, registrar en un mes cerrado, aprobar lo propio o de un familiar, cerrar con un egreso sin comprobante, folios consecutivos con un anulado, registro tardío, ofrenda con gasto del día, suma de la exportación, alteración directa en la base, vista del aportante, recibo sin conexión sincronizado dos veces y restauración del respaldo en una base nueva.

Además se prueban las validaciones y los mensajes en español, el contraste de la paleta en modo claro y oscuro, y lo que ve cada rol en pantalla. Un navegador real recorre todas las pantallas midiendo accesibilidad (WCAG 2.2 AA), las repite con datos extremos, revisa la interacción con teclado y con toque, y hace las tareas de cada rol de principio a fin como quien entra por primera vez, también en el motor de Safari.

Para correrlas en tu equipo (Postgres 16 o superior, con `psql`, `pg_dump` y `pg_restore`, y Node 22):

```sh
PGHOST=localhost PGUSER=postgres tests/correr.sh        # base de datos: aceptación, control y endurecimiento
node --test tests/*.test.mjs                             # validaciones, mensajes, paleta, guía, íconos y copia sin señal
npm install --no-save --prefix tests jsdom@26.1.0 && node tests/pantallas.mjs   # pantallas por rol
```

Las pruebas en el navegador se explican en [tests/navegador/LEEME.md](tests/navegador/LEEME.md).

## Documentos

- [Guía de uso](docs/guia-de-uso.md): qué hace cada rol, cada tarea paso a paso y el glosario. Es la misma guía que trae la app
- [Puesta en marcha](docs/puesta-en-marcha.md) y [actualización](docs/puesta-en-marcha.md#5-actualizar-a-una-versión-nueva)
- [Identidad visual](docs/identidad.md): logo, paleta, tipografía, íconos y forma de hablar
- [Verificación de experiencia](docs/verificacion-de-experiencia.md): cómo se comprueba que cada rol llega a lo suyo, qué se encontró y qué normas se cumplen
- [Estándares de la web](docs/estandares.md): qué se usa de la plataforma y cómo se comprueba
- [Revisión de diciembre de 2026](docs/revision-2026-12.md): el proyecto visto desde ingeniería, diseño, arquitectura, seguridad, base de datos e inteligencia artificial
- [El estatuto y el sistema](docs/estatuto.md): qué pide el estatuto y cómo responde la tesorería
- [Portal de la iglesia](docs/portal.md): cómo encaja la tesorería en el sitio principal
- [Notas legales](docs/legal.md) · [Cambios](CAMBIOS.md)

## Aviso

Este software ayuda a ordenar la tesorería, pero no reemplaza la asesoría de un contador o abogado. Revisa [docs/legal.md](docs/legal.md).

## Licencia

MIT.

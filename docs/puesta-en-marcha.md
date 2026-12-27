# Guía de puesta en marcha

Unos 30 minutos. Necesitas un computador y el correo de la iglesia (o el tuyo) para crear dos cuentas gratuitas: Supabase y Cloudflare. Los nombres de los menús pueden cambiar un poco con el tiempo.

## 1. Base de datos en Supabase

1. Crea una cuenta en [supabase.com](https://supabase.com) y un proyecto nuevo.
   - Región: **South America (São Paulo)**, la más cercana a Chile.
   - Contraseña de la base de datos: genera una larga y guárdala en un lugar seguro. La usarás para el respaldo.
2. Abre **SQL Editor**, crea una consulta nueva, pega todo el contenido de [`supabase/schema.sql`](../supabase/schema.sql) y presiona **Run**. Debe terminar sin errores. Si más adelante hay una versión nueva del archivo, se puede volver a ejecutar sin perder datos.
3. En **Authentication**, ajusta:
   - **Desactiva el registro público** ("Allow new users to sign up"). Las cuentas las crea el tesorero; así nadie se registra con el correo de otra persona.
   - Largo mínimo de contraseña: 10.
   - Deja activado **Confirm email** (viene así): nadie obtiene una sesión con un correo que no controla.
   - La app comprueba estos puntos por ti: el administrador los ve en **Configuración → Revisión de seguridad**.
   - En la configuración de URL, pon como **Site URL** la dirección que te dará Cloudflare en el paso 2.
4. Crea tu usuario: **Authentication → Users → Add user → Create new user**, con tu correo, una contraseña y la opción **Auto Confirm User** marcada.
5. En **Project Settings → API** copia dos datos: la **Project URL** y la clave **anon / publishable**. Esa clave es pública por diseño; nunca uses la clave secreta de servicio (service role).

## 2. Sitio web en Cloudflare Pages

1. Crea una cuenta en [cloudflare.com](https://dash.cloudflare.com/sign-up).
2. En **Workers & Pages**, crea un proyecto de **Pages** conectado a GitHub y elige este repositorio.
3. Configuración de compilación:
   - Comando de compilación: `sh scripts/build-config.sh`
   - Carpeta de salida: `web`
   - Variables de entorno: `SUPABASE_URL` (la Project URL) y `SUPABASE_ANON_KEY` (la clave anon).
   - Opcionales: `IGLESIA` (el nombre que acompaña al logo en la pantalla de ingreso), `PORTAL_URL` (dirección `https://` del sitio de la iglesia, para el enlace «Volver al sitio de la iglesia»), `DIRECCION_PRINCIPAL` (la dirección permanente de la app, con dominio propio; ver la sección 8; **solo en Production**, no en Preview) `INACTIVIDAD_MIN` (minutos sin uso antes de cerrar la sesión; 30 si no se indica) y `SEGURIDAD_CONTACTO` (un `mailto:` o una dirección `https://` donde avisar un problema de seguridad; publica `/.well-known/security.txt`).
   - El mismo comando ajusta las cabeceras de seguridad para que la app solo pueda conectarse a tu proyecto de Supabase.
4. Publica. Cloudflare te da una dirección del tipo `https://tesoreria-xxxx.pages.dev`. Cada cambio en el repositorio se publica solo.
5. Vuelve a Supabase y pon esa dirección como Site URL (paso 1.3).

## 3. Primer ingreso

1. Abre la dirección de Cloudflare y entra con el usuario que creaste.
2. Escribe tu nombre: quedas como **administrador técnico y comisión revisora**, sin el rol de tesorero. Solo funciona una vez, para la primera persona, así que hazlo apenas publiques. Desde ahí asignas los roles a los demás; nadie puede darse a sí mismo un rol que no tiene. Inicio muestra la lista de pasos que faltan para dejar la tesorería lista.
3. En **Configuración**:
   - Nombre y RUT de la iglesia, y la **dirección web de la app** (la de Cloudflare, por ejemplo `https://tesoreria-iar.pages.dev/`): va dentro de los enlaces que se comparten, el recibo verificable y la página pública de metas. Si se abre la app desde esa dirección, basta el botón «Usar la dirección de esta pantalla».
   - **Inicio del registro oficial** (decisión 8). Antes de esa fecha solo se carga historia; después, todo se registra en el sistema.
   - **Egresos sin aprobación hasta**: con 0, todo egreso lo aprueba otra persona (decisión 2).
   - **Custodias**: una por cada lugar donde hay dinero (caja de tesorería, cada cuenta personal que se usa, y la cuenta de la iglesia cuando exista).
   - **Presidente** (Configuración → Presidente): quién es, con el acuerdo de la asamblea que lo eligió. Hace falta antes de usar una custodia «cuenta de la iglesia»: todo lo que sale de ella lo aprueba él (estatuto, art. 26 b).
4. **Carga inicial** (la hace el tesorero, en Configuración):
   - Primero la historia de la planilla «Detalle auditoría tesorería IAR» como CSV o Excel con columnas `fecha, fondo, tipo, categoria, monto, glosa, medio, custodia, folio_original`. La app revisa el archivo completo antes de guardar nada: muestra las filas con error y el total por fondo. Si hay errores no importa nada; si está limpio, importa todo de una vez. Volver a subir el mismo archivo no duplica filas.
   - Después los saldos de apertura del acta de traspaso por fondo y custodia, con fecha anterior a la primera fila de la historia (la app propone el día anterior).
   - Un aprobador que no haya cargado nada la cierra desde **Por aprobar → Revisar y cerrar la carga**, revisando el saldo por fondo y escribiendo CERRAR. Después nadie puede agregar historia ni apertura.
5. Registra los **acuerdos** que respaldan las entregas habituales (ofrenda pastoral, ofrendas de amor, predicadores) y las **deudas** (hipoteca con su calendario de cuotas, préstamo interno). Si quieres mostrar cómo avanza su pago, crea una **meta** para cada una en **Libro → Metas** y decide quién la ve.

Las librerías de la app (Supabase, lectura de Excel y compresión) vienen dentro del repositorio, en `web/vendor`, con su huella de verificación en `web/vendor/LEEME.md`. La app no carga código desde otros sitios.

**Logo e identidad.** El logo y los íconos están en `web/marca/`. Para otra iglesia, reemplaza esos archivos por los suyos con los mismos nombres; los colores se cambian en dos bloques de `web/styles.css` ([identidad.md](identidad.md)).

## 4. Sumar al equipo

Para cada persona:

1. En la app, **Personas → Agregar persona**, con nombre, correo y teléfono. El consentimiento queda pendiente: la persona acepta el aviso de datos al entrar por primera vez. Agregarla no envía ningún correo. Marca si integra el directorio o es familiar directo de alguien del directorio, y su grupo familiar.
2. Con el rol de administrador, abre su ficha → **Roles y acceso** y asigna los roles: contador de ofrenda, receptor de aportes, tesorero, secretario, aprobador (con su tope), comisión revisora o aportante. Quien solo es contador de ofrenda ve tres pantallas (Inicio, Ofrendas y Mi cuenta): cuenta, confirma el conteo de otro sin ver su monto y firma arqueos como segunda persona, sin acceso al libro ni a los datos de las personas.
3. Al guardar los roles, deja marcado **Enviarle un correo para que cree su contraseña**. La app crea su usuario y le llega una invitación. Si se pierde, en su ficha está **Enviar otra invitación**. Para que funcione hay que instalar el envío de correos una vez (más abajo).
4. Sin envío de correos: en Supabase, **Authentication → Users → Add user**, con el mismo correo, una contraseña temporal y **Auto Confirm User**, y se la entregas en persona.
5. Al entrar por primera vez lee el **aviso de datos** y lo acepta con un botón (o no lo acepta, y entonces no puede usar su cuenta). Después, en **Mi cuenta**, cambia su contraseña y activa el segundo factor.

Cuando todos los que registran o aprueban tengan su segundo factor, marca **Exigir segundo factor** en Configuración. El segundo factor (TOTP) está incluido en el plan gratuito de Supabase.

### Envío de correos

Se instala una vez y sirve para las invitaciones y para «Olvidé mi contraseña». Es opcional. Sin él, Supabase solo envía correos a quienes son parte del proyecto.

1. **Servicio de correo.** Crea una cuenta en [Resend](https://resend.com) (tiene plan gratuito) con el correo de la iglesia y agrega tu dominio. Si el dominio está en Cloudflare, **Sign in to Cloudflare** agrega los registros solo. No actives **Receiving** si el dominio ya recibe correo en otra parte.
2. **Clave.** Crea una clave con permiso **Sending access**, solo para ese dominio.
3. **Supabase → Authentication → Emails → SMTP Settings:** host `smtp.resend.com`, puerto `465`, usuario `resend` y la clave como contraseña. Como remitente, una dirección de tu dominio.
4. **Función de invitaciones.** Publica `supabase/functions/invitar` en tu proyecto (`supabase functions deploy invitar`). Es la única parte que usa la clave secreta del proyecto, que Supabase le entrega sola: no hay que copiarla en ningún lado. Quién puede invitar lo decide la base: solo el administrador.
5. **Plantillas,** como sigue. Después prueba con «Olvidé mi contraseña» y tu propio correo.

### Correos en español

Cambia las plantillas en **Authentication → Emails**, que vienen en inglés. Los enlaces abren la app, y la persona toca un botón para usarlos: así no se gastan cuando Hotmail u Outlook los abren solos para revisarlos. Textos sugeridos:

| Plantilla | Asunto | Cuerpo |
|---|---|---|
| Reset Password | Cambia tu contraseña de la tesorería | `<p>Hola:</p><p>Pediste cambiar tu contraseña de la tesorería. Abre este enlace y escribe una nueva. Vale por una hora.</p><p><a href="{{ .SiteURL }}/#c={{ .TokenHash }}">Cambiar mi contraseña</a></p><p>Si no lo pediste, ignora este correo: tu contraseña sigue igual.</p>` |
| Invite user | Te invitaron a la tesorería de la iglesia | `<p>Hola:</p><p>Te crearon un usuario en la tesorería de la iglesia. Abre este enlace para crear tu contraseña.</p><p><a href="{{ .SiteURL }}/#i={{ .TokenHash }}">Activar mi usuario</a></p><p>Si no esperabas esta invitación, ignora este correo.</p>` |
| Change Email Address | Confirma tu nuevo correo | `<p>Para usar este correo en la tesorería, confírmalo aquí:</p><p><a href="{{ .ConfirmationURL }}">Confirmar correo</a></p>` |

Los mensajes de la app ya están en español, incluidos los errores que responde Supabase.

## 5. Actualizar a una versión nueva

1. **Base de datos primero.** En Supabase, **SQL Editor**, pega el `supabase/schema.sql` nuevo completo y presiona **Run**. No borra datos: agrega lo que falta y reemplaza las funciones. Si puedes, pruébalo antes en un proyecto de prueba o en tu equipo (`tests/correr.sh` lo hace contra un Postgres limpio).
2. **Después la app.** Al aceptar el cambio en la rama principal, Cloudflare publica solo.
3. **Comprueba.** Entra como administrador: si la base quedó atrás, la app lo avisa arriba y en **Configuración → Revisión de seguridad**. En **Revisión → Verificar huellas** la bitácora debe seguir intacta.

Hazlo en ese orden. Una app nueva con una base antigua avisa y sigue funcionando; una base nueva con la app antigua también funciona.

**Cómo debe ser un cambio en la base** para que eso siga siendo cierto: lo nuevo se agrega (tablas, columnas que pueden quedar vacías, parámetros con valor por defecto) y nada se renombra ni se quita en el mismo cambio en que la app deja de usarlo. Si una función cambia sus parámetros, la versión anterior se elimina en el mismo archivo y los parámetros nuevos llevan valor por defecto, para que las llamadas de la app anterior sigan funcionando. Al terminar, sube el número de `version_esquema()`.

## 6. Respaldo diario y proyecto siempre activo

El plan gratuito de Supabase **no incluye respaldos** y **pausa el proyecto tras 7 días sin uso**. El flujo `Respaldo diario cifrado` de GitHub Actions resuelve ambas cosas.

**El respaldo vive en un repositorio privado aparte**, no en este. En un repositorio público, cualquier persona con cuenta en GitHub puede descargar los archivos que dejan los flujos; aunque el respaldo va cifrado, no conviene dejarlo al alcance de todos. Para montarlo:

1. Crea un repositorio **privado** (por ejemplo `tesoreria-respaldos`) con un README.
2. Copia `docs/plantillas/respaldo.yml` de este repositorio a `.github/workflows/respaldo.yml` del privado. Si tu copia del sistema no está en `mata-2p/tesoreria-iar`, cambia esa línea del flujo por la tuya.
3. En el repositorio privado, **Settings → Secrets and variables → Actions → New repository secret**, crea los secretos de abajo.
4. En **Actions → Respaldo diario cifrado → Run workflow**, córrelo una vez y comprueba que deja un archivo `respaldo-cifrado` y que el paso **Probar que el respaldo se restaura** quedó en verde: ese paso descifra el respaldo, lo restaura en una base vacía, compara cada tabla de la base con la restaurada (cuántos registros tiene y una huella de su contenido, con todas sus columnas) y corre la verificación de integridad, todos los días. Como compara todas las tablas sin una lista fija, una tabla o una columna nueva del sistema entra sola en la prueba.

**Solo respalda cuando están los dos primeros secretos.** Sin ellos el flujo termina bien y no respalda nada: lo dice con un aviso amarillo en la corrida.

| Secreto | Valor |
|---|---|
| `SUPABASE_DB_URL` | En Supabase, **Connect → Session pooler**, la cadena `postgresql://…` con tu contraseña de base de datos |
| `RESPALDO_CLAVE` | Una frase larga (20 caracteres o más) que solo conozcan el tesorero y el pastor. Anótala en papel y guárdala en la iglesia |

Opcional, para que el respaldo incluya también las fotos y PDF adjuntos: `SUPABASE_URL` (la Project URL) y `SUPABASE_SERVICE_KEY` (la clave secreta de servicio, solo como secreto del repositorio privado, nunca en el código ni en Cloudflare).

- `SUPABASE_URL` es exactamente la **Project URL**, con la forma `https://xxxx.supabase.co`: sin `/rest/v1` ni nada después, y no el enlace del panel (`supabase.com/dashboard/…`). Está en Project Settings → Data API.
- `SUPABASE_SERVICE_KEY` es la clave **secreta** (`sb_secret_…`, en Project Settings → API Keys) o la antigua `service_role`. La clave pública (`sb_publishable_…` o `anon`) no sirve: no ve los archivos privados.
- Si uno de los dos está mal, el respaldo guarda igual la base y deja un aviso amarillo que dice cuál revisar, sin mostrar su valor.

Cada día queda un respaldo cifrado en la pestaña **Actions** del repositorio privado durante 90 días, con la base de datos y los adjuntos. Sin la clave nadie puede leerlo. Descarga uno al mes y guárdalo fuera de GitHub (en un computador o disco de la iglesia).

**Prueba de restauración, una vez al año** (prueba de aceptación 13): crea un proyecto Supabase nuevo y vacío, y restaura ahí.

```sh
gpg --decrypt tesoreria-AAAA-MM-DD.dump.gpg > respaldo.tar && tar -xf respaldo.tar
pg_restore --no-owner --clean --if-exists -d "postgresql://…proyecto-nuevo…" tesoreria-AAAA-MM-DD/base.dump
```

Luego sube la carpeta `adjuntos` al bucket `respaldos` del proyecto nuevo (Storage → Upload, respetando las carpetas), entra con un usuario de la comisión revisora y presiona **Revisión → Verificar huellas**: debe decir que la bitácora está intacta. Las pruebas automáticas del repositorio ya repiten esta restauración en cada cambio.

Además, en **Revisión → Exportar todo (Excel)** y **Descargar adjuntos (zip)** cualquier tesorero, aprobador o integrante de la comisión puede bajar todo en formatos abiertos.

GitHub desactiva las tareas programadas de un repositorio público después de 60 días sin cambios y avisa por correo; basta con reactivarlas en la pestaña Actions.

## 7. Rutina sugerida

| Cuándo | Quién | Qué |
|---|---|---|
| En cada culto | Dos contadores | Uno registra el conteo desde su teléfono; el otro anota el suyo sin ver el primero y confirma. También si no hubo ofrenda |
| Después del culto | Tesorero | Confirma que recibió el dinero y dónde quedó; registra aparte los gastos pagados ese día |
| Al recibir una cuota | Receptor de aportes | Emite el recibo desde el teléfono (funciona sin señal) y lo envía por WhatsApp o correo |
| Al pagar | Tesorero o secretario | Registra el egreso con la foto de la boleta; un aprobador lo aprueba |
| Entregas | Tesorero | Quien recibe confirma con su usuario, firma en pantalla, foto del recibo firmado o enlace a su teléfono |
| Antes del día 5 | Tesorero | Paga la cuota de la hipoteca (la app avisa una semana antes). Al aprobarse el pago, la meta de esa deuda avanza sola |
| Cada mes | Dos personas | Arqueo de caja y cuentas |
| Enero | Tesorero y Comisión Revisora | **Control → Balance anual** del año anterior: se imprime, la comisión lo revisa entre el 1 y el 15 e informa por escrito a la asamblea (estatuto, arts. 26 y 30; ver [estatuto.md](estatuto.md)) |
| Cada mes | Tesorero y un aprobador | El tesorero revisa pendientes y prepara el cierre; el aprobador cierra y publica el resumen |
| Todo el año | Comisión revisora | Revisa, deja observaciones y verifica huellas |
| Cada año | Tesorero y comisión | Prueba de restauración del respaldo y certificado de pagos del acreedor adjunto a la hipoteca |

## 8. Dominio propio y cambio de dirección

La dirección de la app conviene que sea de la iglesia (por ejemplo `https://tesoreria.iglesia.cl/`) y no la del proveedor (`…pages.dev`): así se puede cambiar de proveedor sin que cambie ningún enlace.

Lo que **no** depende de la dirección: los datos, los usuarios, las contraseñas, el segundo factor, las respuestas al aviso de datos y los archivos (la base guarda su ubicación interna y su huella; el enlace para verlos se crea al abrirlos). La base tampoco guarda enlaces completos: guarda el código del recibo o de la entrega, y la app arma la dirección al mostrarlo.

Lo que sí depende: los mensajes ya enviados con la dirección antigua, la sesión abierta en cada teléfono, el ícono instalado y lo guardado sin señal que aún no se envía. Por eso el cambio lo hace la app:

1. **Inscribe el dominio** en [NIC Chile](https://www.nic.cl) a nombre de la iglesia (su RUT), no de una persona, con renovación automática. Si el dominio vence, se caen todos los enlaces.
2. **Conéctalo a Cloudflare.** En Cloudflare, *Add a domain* (plan gratis) y copia sus dos servidores de nombres en NIC Chile. Después, en el proyecto de Pages: *Custom domains → Set up a custom domain* con la dirección elegida.
3. **Fija la dirección principal.** En el proyecto de Pages, *Settings → Variables and Secrets*, agrega `DIRECCION_PRINCIPAL` (por ejemplo `https://tesoreria.iglesia.cl/`) **solo en Production** y vuelve a publicar.
4. **Supabase → Authentication → URL Configuration:** pon la dirección nueva en *Site URL* y agrégala en *Redirect URLs* (deja también la antigua un tiempo).
5. **Cloudflare → el dominio → Caching → Configuration → Browser Cache TTL:** elige **Respect Existing Headers**. Viene en «4 hours» y pasa por encima de lo que pide la app (`web/_headers` dice que `index.html`, `app.js`, `config.js` y los demás se revisen siempre): con 4 horas, después de publicar, un teléfono puede seguir con la versión anterior o mezclar archivos nuevos con viejos. Para comprobarlo, abre la app y en la consola del navegador: `(await fetch('/config.js', {cache: 'no-store'})).headers.get('cache-control')` debe decir `no-cache`.

Desde ahí, quien abra la app o un enlace antiguo en `…pages.dev` pasa sola a la dirección nueva, con el mismo código del recibo o de la meta. Si en ese teléfono quedó algo guardado sin señal, la app primero lo envía (pide entrar con la cuenta si hace falta) y recién después se cambia; mientras, lo avisa arriba. Configuración muestra la dirección fija y los enlaces nuevos ya salen con ella. Cada persona entra una vez con su correo y contraseña en la dirección nueva y vuelve a instalar el ícono.

No borres el proyecto de Pages ni uses una redirección de Cloudflare (*Bulk Redirects*): la redirección dejaría atrapado lo guardado sin señal en la dirección antigua.

## 9. Seguridad de las cuentas y del dominio

La app rechaza a quien no corresponde (lo prueban `tests/ataques.sql` y `tests/endurecimiento.sql`), pero quien entre a la cuenta de Supabase, Cloudflare o GitHub del responsable pasa por encima de la app. Esta lista cierra ese camino. Revísala al instalar y cada vez que cambie el directorio.

**Cuentas del responsable** (correo, GitHub, Cloudflare, Supabase y NIC Chile)

- Segundo factor en las cinco, con app de autenticación o llave de acceso; el SMS solo como respaldo.
- Códigos de recuperación impresos y guardados en la iglesia.
- Un segundo dueño o administrador en Supabase, Cloudflare y GitHub (por ejemplo, el presidente), para no depender de una sola persona.

**En la app**

- Configuración → **Exigir segundo factor**: activado antes de dar roles a otras personas.

**En Supabase → Authentication**

- *Sign In / Providers*: «Allow new users to sign up» y «Allow anonymous sign-ins» desactivados; «Confirm email» activado.
- *Email*: «Secure password change» activado (para cambiar la contraseña hay que haber entrado en las últimas 24 horas) y largo mínimo de 10.

**En el dominio** (Cloudflare → DNS)

- Si el dominio no envía correo, registros que lo digan (SPF `v=spf1 -all`, DMARC `p=reject` y MX nulo), para que nadie pueda enviar correos a nombre de la iglesia. Cloudflare los crea en *DNS → Settings → Email Security*.
- DNSSEC activado en Cloudflare y su registro DS cargado en NIC Chile.
- *Caching → Browser Cache TTL* en **Respect Existing Headers** (sección 8, paso 5).

**Respaldos**

- En un repositorio privado (sección 6). Cada mes, una copia fuera de GitHub. Cada año, una restauración de prueba.

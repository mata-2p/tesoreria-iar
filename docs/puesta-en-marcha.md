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
4. Publica. Cloudflare te da una dirección del tipo `https://tesoreria-xxxx.pages.dev`. Cada cambio en el repositorio se publica solo.
5. Vuelve a Supabase y pon esa dirección como Site URL (paso 1.3).

## 3. Primer ingreso

1. Abre la dirección de Cloudflare y entra con el usuario que creaste.
2. Escribe tu nombre y RUT: quedas como **tesorero**. Esto solo funciona una vez, para la primera persona, así que hazlo apenas publiques.
3. En **Equipo → Editar configuración** pon el nombre y RUT de la iglesia, y el **saldo inicial** con la fecha de la cartola desde la que empiezas.
4. Revisa las **categorías** y carga el **presupuesto** del año.

## 4. Sumar al equipo

Para cada persona:

1. En la app, **Equipo → Agregar persona**, con su nombre, correo y rol.
2. En Supabase, **Authentication → Users → Add user**, con el mismo correo, una contraseña temporal y **Auto Confirm User**.
3. Entrégale la dirección y la contraseña temporal en persona. Al entrar queda habilitada con su rol y puede cambiar su contraseña en **Equipo**.

Los contadores que no usarán el sistema se agregan sin correo: firman el acta en papel y el tesorero registra su firma con la foto.

Si alguien olvida su contraseña, el tesorero le asigna una nueva desde Supabase. Para que llegue un enlace por correo, Supabase exige configurar un servicio de correo propio (SMTP), por ejemplo Brevo, que tiene plan gratuito. Es opcional.

## 5. Respaldo semanal y proyecto siempre activo

El plan gratuito de Supabase **no incluye respaldos** y **pausa el proyecto tras 7 días sin uso**. El flujo `Respaldo semanal cifrado` de GitHub Actions resuelve ambas cosas. En GitHub, **Settings → Secrets and variables → Actions → New repository secret**, crea:

| Secreto | Valor |
|---|---|
| `SUPABASE_DB_URL` | En Supabase, **Connect → Session pooler**, la cadena `postgresql://…` con tu contraseña de base de datos |
| `RESPALDO_CLAVE` | Una frase larga (20 caracteres o más) que solo conozcan el tesorero y el pastor. Anótala en papel y guárdala en la iglesia |

Cada lunes queda un respaldo cifrado en la pestaña **Actions** durante 90 días. Sin la clave nadie puede leerlo, aunque el repositorio sea público. Descarga uno al mes y guárdalo fuera de GitHub.

Para restaurar un respaldo:

```sh
gpg --decrypt tesoreria-AAAA-MM-DD.dump.gpg > respaldo.dump
pg_restore --no-owner --clean --if-exists -d "postgresql://…" respaldo.dump
```

Las fotos de los respaldos no van en ese archivo. Una vez al año, descárgalas desde **Storage → respaldos** en Supabase. Además, desde **Equipo → Descargar respaldo completo** el tesorero puede bajar todos los registros en un archivo.

GitHub desactiva las tareas programadas de un repositorio público después de 60 días sin cambios y avisa por correo; basta con reactivarlas en la pestaña Actions.

## 6. Rutina sugerida

| Cuándo | Quién | Qué |
|---|---|---|
| Después de cada culto | Dos contadores | Crean el acta, la firman y suben la foto del acta en papel |
| Al depositar | Tesorero | Registra el depósito con la foto del comprobante |
| Al gastar | Quien compra | Solicita el egreso con la foto de la boleta; el pastor o revisor aprueba |
| Cada mes | Tesorero | Importa la cartola, concilia y revisa los pendientes |
| Cada mes | Pastor o revisor | Revisa el reporte, marca actas revisadas y verifica la bitácora |
| Cada año | Tesorero | Informe a la asamblea, presupuesto nuevo y certificados a quien los pida |

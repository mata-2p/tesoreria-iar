// Configuración pública de la app. Estos valores NO son secretos:
// la "anon key" (o "publishable key") de Supabase está hecha para ir en el navegador
// y la seguridad la ponen las reglas de la base de datos (RLS + funciones).
// Cópialos desde Supabase > Project Settings > API.
// Nunca pongas aquí la clave secreta de servicio ni contraseñas.
// Al publicar, scripts/build-config.sh genera este archivo desde las variables de entorno.
export const SUPABASE_URL = 'https://TU-PROYECTO.supabase.co';
export const SUPABASE_ANON_KEY = 'TU-ANON-KEY';
// Opcionales:
// export const IGLESIA = 'Nombre de la iglesia';          // acompaña al logo en la pantalla de ingreso
// export const PORTAL_URL = 'https://sitio-de-la-iglesia'; // muestra «Volver al sitio de la iglesia»
// export const DIRECCION_PRINCIPAL = 'https://tesoreria.iglesia.cl/'; // dirección permanente: enlaces y cambio de dirección
// export const INACTIVIDAD_MIN = 30;                       // minutos sin uso antes de cerrar la sesión

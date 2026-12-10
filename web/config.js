// Configuración pública de la app. Estos dos valores NO son secretos:
// la "anon key" (o "publishable key") de Supabase está hecha para ir en el navegador
// y la seguridad la ponen las reglas de la base de datos (RLS + funciones).
// Cópialos desde Supabase > Project Settings > API.
// Nunca pongas aquí la clave secreta de servicio ni contraseñas.
export const SUPABASE_URL = 'https://TU-PROYECTO.supabase.co';
export const SUPABASE_ANON_KEY = 'TU-ANON-KEY';

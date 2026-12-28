// Crea el usuario de una persona de la tesorería y le envía el correo para que elija su contraseña.
//
// Es lo único de la app que usa la clave secreta del proyecto, y por eso corre en Supabase y no en el navegador.
// Quién puede invitar y a quién no se decide aquí: lo decide la base (preparar_invitacion), con la sesión de quien pide.
// La función solo recibe el identificador de la persona; el correo lo entrega la base, nunca el navegador.
// En los registros queda el código del problema, nunca un correo, un nombre ni una clave.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const responder = (estado, cuerpo) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const problema = (estado, code, message) => responder(estado, { code, message });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESPERA_MS = 15000;

// Supabase entrega las claves en un JSON por nombre; los proyectos antiguos, en una variable suelta.
const clave = (nuevas, antigua) => { try { const k = JSON.parse(nuevas || '{}'); const v = k.default || Object.values(k)[0]; if (v) return v; } catch { } return antigua || ''; };
export const claveSecreta = env => clave(env.SUPABASE_SECRET_KEYS, env.SUPABASE_SERVICE_ROLE_KEY);
export const clavePublica = env => clave(env.SUPABASE_PUBLISHABLE_KEYS, env.SUPABASE_ANON_KEY);
// Una clave nueva (sb_…) va solo en «apikey»; una antigua es un JWT y va también en «Authorization».
const conClave = k => ({ apikey: k, ...(k.startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {}) });

export async function atender(pedido, env, pedir = fetch) {
  if (pedido.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (pedido.method !== 'POST') return problema(405, 'metodo', 'Esta dirección solo recibe invitaciones.');
  const sesion = pedido.headers.get('authorization') || '';
  if (!/^Bearer \S+$/.test(sesion)) return problema(401, 'session_expired', 'Tu sesión venció. Vuelve a entrar.');
  let persona = '';
  try { const t = await pedido.text(); if (t.length <= 500) persona = String(JSON.parse(t).persona || ''); } catch { }
  if (!UUID.test(persona)) return problema(400, 'P0001', 'Elige a la persona que vas a invitar.');

  const url = env.SUPABASE_URL, secreta = claveSecreta(env), publica = clavePublica(env);
  if (!url || !secreta || !publica) { console.error('invitar: faltan las claves del proyecto'); return problema(500, 'sin_claves', 'El envío de invitaciones no está bien instalado. Avisa al administrador.'); }
  const enviar = async (ruta, cabeceras, cuerpo) => {
    const r = await pedir(url + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(ESPERA_MS) });
    let datos = null; try { datos = await r.json(); } catch { }
    return { ok: r.ok, estado: r.status, datos, code: String(datos?.error_code || datos?.code || '') };
  };
  const base = (fn) => enviar(`/rest/v1/rpc/${fn}`, { apikey: publica, Authorization: sesion }, { p_persona: persona });

  try {
    const permiso = await base('preparar_invitacion');
    if (!permiso.ok) return problema(permiso.estado, permiso.code, String(permiso.datos?.message || ''));
    const correo = permiso.datos?.email;
    if (!correo) return problema(500, 'sin_correo', 'No se pudo leer el correo de la persona.');

    let tipo = 'invitacion', r = await enviar('/auth/v1/invite', conClave(secreta), { email: correo });
    // Ya tenía usuario (por ejemplo, creado a mano en Supabase) y todavía no entra: recibe el enlace para elegir su contraseña.
    if (!r.ok && ['email_exists', 'user_already_exists'].includes(r.code)) { tipo = 'clave'; r = await enviar('/auth/v1/recover', conClave(publica), { email: correo }); }
    if (!r.ok) { console.error('invitar: el correo no salió', r.estado, r.code); return problema(r.estado === 429 ? 429 : 502, r.code || 'correo', 'No se pudo enviar el correo.'); }

    const nota = await base('anotar_invitacion');
    if (!nota.ok) console.error('invitar: salió el correo, pero no se anotó', nota.estado, nota.code);
    return responder(200, { ok: true, tipo });
  } catch (e) {
    console.error('invitar: sin respuesta', e?.name || 'error');
    return problema(504, 'request_timeout', 'La operación tardó demasiado. Inténtalo de nuevo.');
  }
}

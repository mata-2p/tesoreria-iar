// La función «invitar» de Supabase (supabase/functions/invitar/invitar.js), con un servidor de mentira.
// Lo que se cuida: que la base decida siempre primero, que la clave secreta no salga de donde debe y que nada de una persona quede en los registros.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { atender, claveSecreta, clavePublica } from '../supabase/functions/invitar/invitar.js';
const P = '11111111-2222-3333-4444-555555555555', CORREO = 'persona@ejemplo.cl';
const ENV = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_SECRETA"}', SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_PUBLICA"}' };
const pedido = (cuerpo = { persona: P }, cab = { authorization: 'Bearer sesion-de-quien-pide' }, method = 'POST') => new Request('https://x.supabase.co/functions/v1/invitar', { method, headers: cab, ...(method === 'POST' ? { body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) } : {}) });
const json = (estado, c) => new Response(c === undefined ? null : JSON.stringify(c), { status: estado });
// rutas: { 'final de la ruta': Response | () => Response }. Anota cada pedido.
function servidor(rutas) {
  const vistos = [], base = { preparar_invitacion: () => json(200, { email: CORREO }), invite: () => json(200, { id: 'u1' }), recover: () => json(200, {}), anotar_invitacion: () => new Response(null, { status: 204 }), ...rutas };
  return { vistos, pedir: async (url, o) => { const r = url.split('/').pop(); vistos.push({ r, url, cab: o.headers, cuerpo: JSON.parse(o.body) }); const x = base[r]; if (!x) throw new Error('ruta inesperada ' + url); return x(); } };
}
const registros = async fn => { const antes = console.error, l = []; console.error = (...a) => l.push(a.join(' ')); try { return [await fn(), l.join('\n')]; } finally { console.error = antes; } };

test('invita: primero pregunta a la base con la sesión de quien pide, después envía el correo y lo anota', async () => {
  const s = servidor({}), r = await atender(pedido(), ENV, s.pedir);
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true, tipo: 'invitacion' });
  assert.deepEqual(s.vistos.map(v => v.r), ['preparar_invitacion', 'invite', 'anotar_invitacion']);
  assert.equal(s.vistos[0].cab.Authorization, 'Bearer sesion-de-quien-pide'); assert.deepEqual(s.vistos[0].cuerpo, { p_persona: P });
  assert.deepEqual(s.vistos[1].cuerpo, { email: CORREO }, 'el correo lo entrega la base');
});
test('la clave secreta va solo a crear el usuario, y nunca en la respuesta', async () => {
  const s = servidor({}), r = await atender(pedido(), ENV, s.pedir), txt = await r.text();
  assert.deepEqual(s.vistos.filter(v => JSON.stringify(v.cab).includes('SECRETA')).map(v => v.r), ['invite']);
  assert.equal(s.vistos[1].cab.Authorization, undefined, 'una clave nueva no va en Authorization');
  assert.ok(!txt.includes('SECRETA') && !txt.includes(CORREO));
});
test('si la base dice que no, no se crea nada y se entrega su motivo', async () => {
  const s = servidor({ preparar_invitacion: () => json(400, { code: 'P0001', message: 'Esta acción corresponde a: admin.', details: 'interno' }) }), r = await atender(pedido(), ENV, s.pedir);
  assert.equal(r.status, 400); assert.deepEqual(await r.json(), { code: 'P0001', message: 'Esta acción corresponde a: admin.' });
  assert.deepEqual(s.vistos.map(v => v.r), ['preparar_invitacion']);
});
test('un correo escrito por el navegador no se usa', async () => {
  const s = servidor({}); await atender(pedido({ persona: P, email: 'otro@ejemplo.cl' }), ENV, s.pedir);
  assert.ok(!JSON.stringify(s.vistos).includes('otro@ejemplo.cl'));
});
test('quien ya tenía usuario recibe el enlace para elegir su contraseña', async () => {
  const s = servidor({ invite: () => json(422, { code: 422, error_code: 'email_exists', msg: 'x' }) }), r = await atender(pedido(), ENV, s.pedir);
  assert.deepEqual(await r.json(), { ok: true, tipo: 'clave' });
  assert.deepEqual(s.vistos.map(v => v.r), ['preparar_invitacion', 'invite', 'recover', 'anotar_invitacion']);
  assert.ok(!JSON.stringify(s.vistos[2].cab).includes('SECRETA'));
});
test('si el correo no sale, no se anota como enviado; se entrega el código y no se registra el correo', async () => {
  const s = servidor({ invite: () => json(400, { error_code: 'email_address_not_authorized', msg: `Email address "${CORREO}" not authorized` }) });
  const [r, log] = await registros(() => atender(pedido(), ENV, s.pedir)), c = await r.json();
  assert.equal(r.status, 502); assert.equal(c.code, 'email_address_not_authorized'); assert.ok(!JSON.stringify(c).includes(CORREO));
  assert.ok(!s.vistos.some(v => v.r === 'anotar_invitacion')); assert.match(log, /email_address_not_authorized/); assert.ok(!log.includes(CORREO));
});
test('demasiados correos seguidos se avisa como tal', async () => {
  const s = servidor({ invite: () => json(429, { error_code: 'over_email_send_rate_limit' }) }), [r] = await registros(() => atender(pedido(), ENV, s.pedir));
  assert.equal(r.status, 429); assert.equal((await r.json()).code, 'over_email_send_rate_limit');
});
test('si no se pudo anotar, la invitación igual salió', async () => {
  const s = servidor({ anotar_invitacion: () => json(500, { code: 'XX' }) }), [r, log] = await registros(() => atender(pedido(), ENV, s.pedir));
  assert.equal(r.status, 200); assert.match(log, /no se anotó/);
});
test('sin sesión, sin persona válida o con otro método no se pregunta nada', async () => {
  const s = servidor({});
  assert.equal((await atender(pedido({ persona: P }, {}), ENV, s.pedir)).status, 401);
  for (const c of [{}, { persona: 'x' }, { persona: P + "' or 1=1" }, 'no es json', JSON.stringify({ persona: P, relleno: 'a'.repeat(600) })]) assert.equal((await atender(pedido(c), ENV, s.pedir)).status, 400, JSON.stringify(c).slice(0, 40));
  assert.equal((await atender(pedido(null, {}, 'GET'), ENV, s.pedir)).status, 405);
  const o = await atender(pedido(null, {}, 'OPTIONS'), ENV, s.pedir); assert.equal(o.status, 204); assert.match(o.headers.get('access-control-allow-headers'), /authorization/);
  assert.equal(s.vistos.length, 0);
});
test('si el servidor no responde, lo dice sin mostrar el detalle', async () => {
  const [r, log] = await registros(() => atender(pedido(), ENV, async () => { throw new TypeError(`fetch failed ${CORREO}`); }));
  assert.equal(r.status, 504); assert.ok(!(await r.text()).includes(CORREO)); assert.ok(!log.includes(CORREO));
});
test('sirve con las claves nuevas y con las antiguas', async () => {
  assert.equal(claveSecreta(ENV), 'sb_secret_SECRETA'); assert.equal(clavePublica(ENV), 'sb_publishable_PUBLICA');
  const viejo = { SUPABASE_URL: ENV.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: 'eyJsecreta', SUPABASE_ANON_KEY: 'eyJpublica' };
  assert.equal(claveSecreta(viejo), 'eyJsecreta'); assert.equal(claveSecreta({ SUPABASE_SECRET_KEYS: 'roto', SUPABASE_SERVICE_ROLE_KEY: 'eyJ1' }), 'eyJ1');
  const s = servidor({}); await atender(pedido(), viejo, s.pedir); assert.equal(s.vistos[1].cab.Authorization, 'Bearer eyJsecreta');
  const [r] = await registros(() => atender(pedido(), { SUPABASE_URL: ENV.SUPABASE_URL }, s.pedir)); assert.equal(r.status, 500);
});
test('las plantillas de correo de la guía llevan a la app y con el enlace que la app entiende', () => {
  const g = fs.readFileSync(new URL('../docs/puesta-en-marcha.md', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(g, /\{\{ \.SiteURL \}\}\/#i=\{\{ \.TokenHash \}\}/); assert.match(g, /\{\{ \.SiteURL \}\}\/#c=\{\{ \.TokenHash \}\}/);
  assert.ok(app.includes('/^#[ic]=[\\w-]+$/'));
});

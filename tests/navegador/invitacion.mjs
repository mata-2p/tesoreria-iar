// Invitación por correo en un navegador real: el administrador da un rol y la app pide la invitación; la persona llega desde el enlace
// del correo, crea su contraseña y entra. También un enlace vencido, y cambiar la contraseña cuando hay segundo factor.
// Uso: node tests/navegador/invitacion.mjs <carpeta web> [capturas] [--motor=webkit]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/invitacion.mjs <carpeta web> [capturas]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), FOTOS = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '';
const MOTOR = process.argv.includes('--motor=webkit') ? webkit : chromium;
const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8'), AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const leer = rol => JSON.parse(fs.readFileSync(new URL(`./fixtures/${rol}.json`, import.meta.url)));
const browser = await MOTOR.launch();
async function abrir(fx, { hash = '', ancho = 390, antes = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)}; ${antes}`);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e)));
  await page.goto('https://tesoreria.local/' + hash); await page.waitForTimeout(800); return { ctx, page, errores };
}
const llamadas = (page, fn) => page.evaluate(f => window.__LLAMADAS.filter(x => x.fn === f).map(x => x.args), fn);
const texto = (page, sel = 'body') => page.textContent(sel);
const axe = async page => { await page.addScriptTag({ content: AXE }); return page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ':' + v.nodes.length)); };
const foto = async (page, n) => { if (FOTOS) await page.screenshot({ path: path.join(FOTOS, n + '.png') }); };

// ---------- quien invita: un administrador ----------
const adm = leer('tesorero'), yo = adm.tables.personas.find(p => p.user_id === adm.uid); yo.roles = [...new Set([...yo.roles, 'admin'])];
const base = adm.tables.personas.find(p => p.tipo === 'persona' && !p.anonimizado && p.id !== yo.id);
const nueva = { ...base, id: '99999999-0000-4000-8000-000000000001', nombre: 'Invitada De Prueba', nombres: null, apellido_paterno: null, apellido_materno: null, email: 'invitada@ejemplo.cl', roles: [], user_id: null, invitado_at: null, activo: true, anonimizado: false };
adm.tables.personas.push(nueva);
for (const ancho of [390, 1280]) {
  const { ctx, page, errores } = await abrir(adm, { hash: '#personas', ancho }), t = `${ancho} px: `;
  const ficha = () => page.evaluate(id => document.querySelector(`[data-a="m"][data-id="persona:${id}"]`)?.click(), nueva.id);
  await page.fill('#view input[type=search], #view input[data-pfil], #view .busca input', 'Invitada').catch(() => { }); await page.waitForTimeout(400);
  await ficha(); await page.waitForTimeout(300);
  ok(!(await page.locator('#md [data-a="invitar"]').count()) && /Sin usuario/.test(await texto(page, '#md')), t + 'sin un rol no se ofrece invitar');
  await page.click(`#md [data-id="roles:${nueva.id}"]`); await page.waitForTimeout(300);
  ok(await page.isChecked('#md [name=invitar]') && /Enviarle un correo para que cree su contraseña/.test(await texto(page, '#md')), t + 'al dar un rol, la invitación viene marcada');
  ok(await page.evaluate(() => { const r = document.querySelector('#md [name=invitar]').closest('label').getBoundingClientRect(); return r.height >= 24; }), t + 'la casilla se puede tocar');
  const ax = await axe(page); ok(!ax.length, t + 'el formulario cumple WCAG 2.2 AA (axe) ' + ax.join(', ')); await foto(page, `roles-${ancho}`);
  await page.check('#md [name=r][value=secretario]');
  await page.evaluate(id => { const p = window.__FX.tables.personas.find(x => x.id === id); p.roles = ['secretario']; }, nueva.id);   // como lo deja la base
  await page.click('#md form[data-f=roles] button.guardar'); await page.waitForTimeout(700);
  const rol = await llamadas(page, 'asignar_roles'), inv = await llamadas(page, 'funcion:invitar');
  ok(rol.length === 1 && rol[0].p_roles.includes('secretario') && inv.length === 1 && JSON.stringify(inv[0]) === JSON.stringify({ persona: nueva.id }), t + 'guarda el rol y pide la invitación solo con el identificador de la persona');
  ok(/Roles actualizados\. Invitación enviada a invitada@ejemplo\.cl/.test(await texto(page, '#toast')), t + 'dice a qué correo salió');
  // desde la ficha: enviar otra, y los motivos cuando no sale
  await page.evaluate(id => { window.__FX.tables.personas.find(x => x.id === id).invitado_at = '2026-12-27T15:00:00Z'; }, nueva.id);
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(id => { const p = window.__FX.tables.personas.find(x => x.id === id); p.roles = ['secretario']; p.invitado_at = '2026-12-27T15:00:00Z'; }, nueva.id);
  await page.evaluate(() => window.__AUTH && window.__AUTH('SIGNED_IN')); await page.waitForTimeout(700);
  await ficha(); await page.waitForTimeout(300);
  ok(/Invitación enviada el 27-12-26.*Todavía no entra/.test(await texto(page, '#md')) && (await texto(page, '#md [data-a="invitar"]')) === 'Enviar otra invitación', t + 'la ficha dice cuándo se envió y ofrece enviar otra');
  await foto(page, `ficha-${ancho}`);
  const falla = async (nombre, estado, cuerpo) => { await page.evaluate(([n, e, c]) => { window.__FUNCION_ERROR = () => ({ name: n, message: 'x', context: c ? { status: e, json: async () => c } : new TypeError('Failed to fetch') }); }, [nombre, estado, cuerpo]); await page.click('#toast [data-a="toast-x"]', { timeout: 1000 }).catch(() => { }); await page.click('#md [data-a="invitar"]'); await page.waitForTimeout(500); return texto(page, '#toast'); };
  ok(/aún no está instalado en Supabase/.test(await falla('FunctionsFetchError', 0, null)), t + 'si la función no está publicada, lo dice');
  ok(/falta configurar el servicio de correo/.test(await falla('FunctionsHttpError', 502, { code: 'email_address_not_authorized', message: 'No se pudo enviar el correo.' })), t + 'si falta el servicio de correo, lo dice');
  ok(/^Espera un minuto/.test(await falla('FunctionsHttpError', 400, { code: 'P0001', message: 'Espera un minuto.' })), t + 'una regla de la base se muestra tal como la dice');
  ok(/Ya se envió un correo hace poco/.test(await falla('FunctionsHttpError', 429, { code: 'over_email_send_rate_limit', message: '' })), t + 'demasiados correos seguidos, en palabras simples');
  ok(!errores.length, t + 'sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
{ // quien no es administrador no ve el botón
  const fx = leer('tesorero'); fx.tables.personas.find(p => p.user_id === fx.uid).roles = ['tesorero']; fx.tables.personas.push({ ...nueva, roles: ['secretario'] });
  const { ctx, page } = await abrir(fx, { hash: '#personas', ancho: 1280 });
  await page.fill('#view input[type=search], #view input[data-pfil], #view .busca input', 'Invitada').catch(() => { }); await page.waitForTimeout(400);
  await page.evaluate(id => document.querySelector(`[data-a="m"][data-id="persona:${id}"]`)?.click(), nueva.id); await page.waitForTimeout(300);
  ok(/Invitada De Prueba/.test(await texto(page, '#md')) && !(await page.locator('#md [data-a="invitar"]').count()), 'quien no es administrador no puede invitar'); await ctx.close();
}

// ---------- quien recibe el correo ----------
const inv = leer('aportante');
{ const { ctx, page, errores } = await abrir(inv, { hash: '#i=abc123DEF', antes: 'if (!sessionStorage.getItem("entro")) window.__SIN_SESION = true;' });
  ok(/Te invitaron a la tesorería/.test(await texto(page, '#view h1')) && !(await page.evaluate(() => window.__ENLACES)), 'abrir el enlace no lo gasta: espera a que la persona toque el botón');
  const ax = await axe(page); ok(!ax.length, 'la bienvenida cumple WCAG 2.2 AA (axe) ' + ax.join(', ')); await foto(page, 'enlace-invitacion');
  await page.click('[data-a="enlace-usar"]'); await page.waitForTimeout(600);
  const e = await page.evaluate(() => window.__ENLACES);
  ok(e?.length === 1 && e[0].type === 'invite' && e[0].token_hash === 'abc123DEF', 'al tocarlo, usa el enlace una vez');
  ok(/Crea tu contraseña/.test(await texto(page, '#view h1')) && await page.isVisible('#view form[data-f=newpass]') && !(await page.$('#nav a')), 'lo primero es crear la contraseña, antes de ver nada más');
  ok(!/abc123DEF/.test(page.url()), 'el enlace desaparece de la dirección'); await foto(page, 'crear-contrasena');
  const ax2 = await axe(page); ok(!ax2.length, 'crear la contraseña cumple WCAG 2.2 AA (axe) ' + ax2.join(', '));
  await page.evaluate(() => sessionStorage.setItem('entro', '1')); await page.reload(); await page.waitForTimeout(800);
  ok(/Crea tu contraseña/.test(await texto(page, '#view h1')), 'si recarga la página antes de guardarla, sigue pidiéndola');
  await page.fill('#np', 'una frase larga de prueba'); await page.click('#view form[data-f=newpass] button'); await page.waitForTimeout(700);
  ok(JSON.stringify(await page.evaluate(() => window.__CLAVES)) === '[["password"]]' && /Contraseña creada/.test(await texto(page, '#toast')), 'guarda la contraseña y lo dice');
  ok(!(await page.$('#view form[data-f=newpass]')) && (await page.evaluate(() => sessionStorage.getItem('tes-debe-clave'))) === null, 'y sigue a la app'); 
  ok(!errores.length, 'invitación: sin errores de JavaScript ' + errores.join('|')); await ctx.close(); }
{ const { ctx, page } = await abrir(inv, { hash: '#i=vencido', antes: 'window.__SIN_SESION = true; window.__ENLACE_ERROR = { code: "otp_expired", status: 403, message: "Email link is invalid or has expired" };' });
  await page.click('[data-a="enlace-usar"]'); await page.waitForTimeout(400);
  ok(/Este enlace ya no sirve/.test(await texto(page, '#view h1')) && /venció/.test(await texto(page, '#view')), 'un enlace vencido lo dice en palabras simples'); await foto(page, 'enlace-vencido');
  await page.click('[data-a="enlace-otro"]'); await page.waitForTimeout(300);
  ok(/Recuperar contraseña/.test(await texto(page, '#view')) && !(await page.evaluate(() => sessionStorage.getItem('tes-debe-clave'))), 'y desde ahí puede pedir otro');
  await page.fill('#ae', 'invitada@ejemplo.cl'); await page.click('#view form[data-f=auth] button'); await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.__RESETS))?.[0] === 'invitada@ejemplo.cl', 'pedir otro enlace lo solicita a ese correo'); await ctx.close(); }
{ const { ctx, page } = await abrir(leer('tesorero'), { hash: '#c=xyz789', antes: 'window.__SIN_SESION = true; window.__AAL = { currentLevel: "aal1", nextLevel: "aal2" };' });
  ok(/Cambiar tu contraseña/.test(await texto(page, '#view h1')), 'el enlace de contraseña nueva tiene su propio texto');
  await page.click('[data-a="enlace-usar"]'); await page.waitForTimeout(700);
  ok(/Segundo factor/.test(await texto(page, '#view h1')) && !(await page.$('#view form[data-f=newpass]')), 'con segundo factor, primero pide el código'); 
  await page.fill('#mc', '123456'); await page.click('#view form[data-f=mfa] button'); await page.waitForTimeout(700);
  ok(/Nueva contraseña/.test(await texto(page, '#view h1')), 'y después la contraseña nueva');
  await page.fill('#np', 'otra frase larga de prueba'); await page.click('#view form[data-f=newpass] button'); await page.waitForTimeout(700);
  ok(/Contraseña actualizada/.test(await texto(page, '#toast')) && await page.$('#nav a'), 'la cambia y entra a la app'); await ctx.close(); }
{ const { ctx, page } = await abrir(inv, { hash: '#access_token=x&refresh_token=y&type=invite' });
  ok(/Crea tu contraseña/.test(await texto(page, '#view h1')) && !(await page.$('#nav a')), 'con la plantilla de correo original de Supabase, también crea su contraseña antes de seguir'); await ctx.close(); }
{ const { ctx, page } = await abrir(inv, { hash: '#i=<img src=x onerror=alert(1)>', antes: 'window.__SIN_SESION = true;' });
  ok(/Entrar a la tesorería/.test(await texto(page, '#view')) && !(await page.$('#view img[src="x"]')), 'un enlace con otra forma no se usa ni se muestra'); await ctx.close(); }
await browser.close();
console.log(fallas ? `Invitación: ${fallas} FALLARON` : 'Invitación: todo bien');
process.exit(fallas ? 1 : 0);

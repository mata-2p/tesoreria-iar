// Aviso de datos en el primer ingreso, en un navegador real: quien aún no responde ve solo el aviso; «No acepto» pide
// confirmación y queda registrado; «Acepto» lo deja entrar; en Mi cuenta puede retirar su autorización con un botón.
// Uso: node tests/navegador/consentimiento.mjs <carpeta web> [capturas] [--motor=webkit]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/consentimiento.mjs <carpeta web> [capturas]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), FOTOS = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '';
const MOTOR = process.argv.includes('--motor=webkit') ? webkit : chromium;
const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const { AVISO_DATOS } = await import(new URL('../../web/guia.js', import.meta.url));
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await MOTOR.launch();
async function abrir(rol, ancho = 390) {
  const fx = JSON.parse(fs.readFileSync(new URL(`./fixtures/${rol}.json`, import.meta.url)));
  const yo = fx.tables.personas.find(p => p.user_id === fx.uid) || fx.tables.personas[0];
  fx.tables.consentimientos = (fx.tables.consentimientos || []).filter(c => c.persona_id !== yo.id);   // esta persona aún no responde
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)};`);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e)));
  await page.goto('https://tesoreria.local/'); await page.waitForTimeout(800); return { ctx, page, errores, yo };
}
// la base guarda la respuesta: el cliente simulado la agrega a la tabla, como haría la función de la base
const responde = (page, yo, decision) => page.evaluate(([id, v, d]) => { window.__FX.tables.consentimientos.push({ id: 'k' + Date.now(), persona_id: id, version: v, decision: d, texto_sha256: '0'.repeat(64), created_at: new Date().toISOString() }); }, [yo.id, AVISO_DATOS.version, decision]);
const llamadas = (page, fn) => page.evaluate(f => window.__LLAMADAS.filter(x => x.fn === f).map(x => x.args), fn);

for (const rol of ['aportante', 'tesorero']) {
  const { ctx, page, errores, yo } = await abrir(rol);
  ok(/Tus datos en la tesorería/.test(await page.textContent('#view h1')), `${rol}: al entrar, lo primero es el aviso de datos`);
  ok(!(await page.$('#nav a')) && !(await page.isVisible('#hero .hk')), `${rol}: no ve nada más de la app hasta responder`);
  ok(await page.isVisible('header.top #salir'), `${rol}: puede salir sin responder`);
  if (FOTOS && rol === 'aportante') await page.screenshot({ path: path.join(FOTOS, 'aviso-telefono.png'), fullPage: true });
  await page.addScriptTag({ content: AXE }); await page.click('details.aviso-det > summary');
  const ax = await page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ':' + v.nodes.length));
  ok(!ax.length, `${rol}: el aviso cumple WCAG 2.2 AA (axe), con el texto completo abierto ` + ax.join(', '));
  await page.click('details.aviso-det > summary');
  if (rol === 'aportante') {
    await page.click('[data-a="datos-no"]'); await page.waitForTimeout(100);
    ok(/¿Seguro\?/.test(await page.textContent('#aviso-bot')) && (await page.evaluate(() => document.activeElement.dataset.a)) === 'datos-volver', '«No acepto» pide confirmar, con el foco en «Volver»');
    ok((await llamadas(page, 'responder_consentimiento')).length === 0, 'todavía no se registra nada');
    await responde(page, yo, 'rechaza'); await page.click('[data-a="datos-no-si"]'); await page.waitForTimeout(300);
    const ll = await llamadas(page, 'responder_consentimiento');
    ok(ll.length === 1 && ll[0].p_acepta === false && ll[0].p_version === AVISO_DATOS.version && /^[0-9a-f]{64}$/.test(ll[0].p_sha256), '«Sí, no acepto» registra la respuesta con la versión y la huella del aviso');
    ok(/respondiste que no aceptas/.test(await page.textContent('#view')), 'queda a la vista que no aceptó, y puede cambiar de opinión');
  }
  await responde(page, yo, 'acepta'); await page.click('[data-a="datos-acepto"]'); await page.waitForTimeout(600);
  const ll = await llamadas(page, 'responder_consentimiento');
  ok(ll.at(-1)?.p_acepta === true, `${rol}: «Acepto» registra la respuesta`);
  ok(!/Tus datos en la tesorería/.test(await page.textContent('#view')) && await page.$('#nav a'), `${rol}: después de aceptar entra a la app`);
  // Mi cuenta: retirar
  await page.goto('https://tesoreria.local/#cuenta'); await page.waitForTimeout(400);
  ok(/Aceptaste el aviso de datos/.test(await page.textContent('#datos-box')), `${rol}: Mi cuenta muestra cuándo aceptó`);
  await page.click('[data-a="datos-retirar"]'); await page.waitForTimeout(100);
  ok(/¿Retirar tu autorización\?/.test(await page.textContent('#datos-box')), `${rol}: retirar también pide confirmar`);
  await responde(page, yo, 'retira'); await page.click('[data-a="datos-retirar-si"]'); await page.waitForTimeout(400);
  ok((await llamadas(page, 'retirar_consentimiento')).length === 1, `${rol}: «Sí, retirar» registra el retiro`);
  ok(/Retiraste tu autorización/.test(await page.textContent('#view')), `${rol}: después de retirar vuelve al aviso y lo dice`);
  ok(!errores.length, `${rol}: sin errores de JavaScript ` + errores.join('|'));
  await ctx.close();
}
{ // la ficha de una persona con usuario dice qué respondió
  const { ctx, page, yo } = await abrir('tesorero', 1280);
  await responde(page, yo, 'acepta'); await page.click('[data-a="datos-acepto"]'); await page.waitForTimeout(500);
  await page.goto('https://tesoreria.local/#personas'); await page.waitForTimeout(400);
  const otra = await page.evaluate(() => { const p = window.__FX.tables.personas.find(x => x.user_id && x.tipo === 'persona' && !x.anonimizado && x.email === 'aportante@ejemplo.cl'); return p?.id; });
  if (otra) {
    await page.click(`[data-a="m"][data-id="persona:${otra}"]`).catch(() => {}); await page.waitForTimeout(300);
    const md = await page.textContent('#md').catch(() => '');
    ok(/Aviso de datos en la app/.test(md) && /(Aceptó|No aceptó|Retiró|Aún no responde)/.test(md), 'la ficha de una persona con usuario dice qué respondió en la app');
  }
  await ctx.close();
}
await browser.close();
console.log(fallas ? `Consentimiento: ${fallas} FALLARON` : 'Consentimiento: todo bien');
process.exit(fallas ? 1 : 0);

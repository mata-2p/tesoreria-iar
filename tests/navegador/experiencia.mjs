// Verificación de experiencia: cada rol entra por primera vez, en un teléfono, y hace lo suyo de principio a fin.
// No mira si el código está bien, sino si la persona llega: que la bienvenida sea corta, que el recorrido muestre bloques reales,
// que cada tarea de su rol se alcance en pocos toques con los pasos a la vista, que cada pantalla tenga ayuda y que nada deje a la persona sin salida.
// Uso: node tests/navegador/experiencia.mjs <carpeta web> [archivo de resumen .md]   (antes: los pasos de tests/navegador/LEEME.md)
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
import { ROLES_GUIA, procesosDe, rolesDeGuia } from '../../web/guia.js';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/experiencia.mjs <carpeta web> [resumen.md]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const ROLES = ['contador', 'receptor', 'tesorero', 'secretario', 'aprobador', 'revisor', 'aportante'];
const MAX_TOQUES = 3, MAX_PALABRAS_BIENVENIDA = 60, MAX_PALABRAS_PARADA = 28;
let fallas = 0; const filas = [];
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; return c; };
const palabras = t => (t || '').trim().split(/\s+/).filter(Boolean).length;
const browser = await chromium.launch();
for (const rol of ROLES) {
  const fx = JSON.parse(fs.readFileSync(new URL(`./fixtures/${rol}.json`, import.meta.url)));
  const yo = (fx.tables.personas || []).find(p => p.user_id === fx.uid), roles = rolesDeGuia(yo?.roles), nombre = roles.map(r => ROLES_GUIA[r].titulo).join(' + ');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)};`);
  const page = await ctx.newPage(), errores = []; page.on('pageerror', e => errores.push(String(e)));
  const txt = s => page.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
  const limpio = () => page.evaluate(() => !document.querySelector('.rec') && !document.querySelector('#ov.on') && !document.querySelector('[inert]'));
  await page.goto('http://tesoreria.local/'); await page.waitForTimeout(800);
  console.log(`\n== ${nombre}`);
  // 1. primera visita
  const bv = await txt('.bienvenida');
  ok(bv.includes(ROLES_GUIA[roles[0]].titulo) && palabras(bv) <= MAX_PALABRAS_BIENVENIDA, `${rol}: la bienvenida nombra el rol y se lee de un vistazo (${palabras(bv)} palabras, máximo ${MAX_PALABRAS_BIENVENIDA})`);
  // 2. recorrido guiado: bloques reales, a la vista, con frases cortas
  await page.tap('.bienvenida [data-a="recorrido"]'); await page.waitForTimeout(350);
  const paradas = [], mal = [];
  for (let k = 0; k < 9; k++) {
    const r = await page.evaluate(() => { const c = document.querySelector('.rec-caja'), f = document.querySelector('.rec-foco'); if (!c) return null; const a = c.getBoundingClientRect(), b = f.getBoundingClientRect();
      return { t: document.querySelector('#rec-t').textContent, x: document.querySelector('#rec-x').textContent, fin: document.querySelector('[data-rec=sig]').textContent === 'Listo',
        visto: a.top >= 0 && a.bottom <= innerHeight + 1 && a.left >= 0 && a.right <= innerWidth + 1 && b.width > 20 && b.height > 20, tapa: b.height < innerHeight * 0.5 && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom) }; });
    if (!r) break; paradas.push(r.t);
    if (!r.visto) mal.push(`${r.t}: no queda a la vista`); if (r.tapa) mal.push(`${r.t}: la explicación tapa el bloque`); if (palabras(r.x) > MAX_PALABRAS_PARADA) mal.push(`${r.t}: ${palabras(r.x)} palabras`);
    await page.tap('[data-rec=sig]'); await page.waitForTimeout(280); if (r.fin) break;
  }
  ok(paradas.length >= 3 && paradas.length <= 6 && paradas.at(-1) === 'Ayuda, siempre aquí' && !mal.length, `${rol}: el recorrido muestra ${paradas.length} bloques reales y termina en la ayuda (${paradas.join(' > ')}) ${mal.join('; ')}`);
  ok(await limpio() && !(await page.$('.bienvenida')), `${rol}: al terminar el recorrido la pantalla queda libre y la bienvenida no vuelve`);
  // 3. cada tarea de su rol: pocos toques, pasos a la vista, y salida
  const tareas = procesosDe(yo?.roles), lentas = [], sinPasos = [], sinSalida = [];
  for (const t of tareas) {
    await page.goto('http://tesoreria.local/#guia'); await page.waitForTimeout(250);                    // toque 1: Guía (pestaña junto a Inicio)
    const chip = await page.$(`.chipr[data-id="${t.roles.find(r => roles.includes(r))}"][aria-pressed="false"]`); let toques = 1;
    if (chip) { await chip.tap(); await page.waitForTimeout(150); toques++; }                            // solo quien tiene más de un rol
    const abierta = await page.$eval(`#proc-${t.id}`, d => d.open).catch(() => null);
    if (abierta === null) { sinPasos.push(t.titulo + ' (no aparece en la guía)'); continue; }
    if (!abierta) { await page.tap(`#proc-${t.id} summary`); await page.waitForTimeout(120); toques++; }  // abrir la tarea
    const pasos = (await page.$$(`#proc-${t.id} ol.pasos-n li`)).length;
    if (pasos < 3 || !(await txt(`#proc-${t.id}`)).includes('Por qué importa')) sinPasos.push(t.titulo);
    if (!t.accion) { filas.push([nombre, t.titulo, toques, 'Pasos en la guía (no tiene pantalla propia)']); continue; }
    await page.tap(`#proc-${t.id} [data-a="hacer"]`); await page.waitForTimeout(350); toques++;          // hacerla
    const enFormulario = t.accion[0] === 'm' ? await page.evaluate(() => !!document.querySelector('#ov.on #md form') && document.querySelectorAll('#md details.pasos-f[open] li').length >= 3 && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) : null;
    const enPantalla = t.accion[0] === 'v' ? page.url().endsWith('#' + t.accion[1]) && (await page.$$('.acomp ol.pasos-n li')).length >= 3 : null;
    if (!(enFormulario ?? enPantalla)) sinPasos.push(t.titulo + ' (al hacerla, los pasos no quedan a la vista)');
    if (toques > MAX_TOQUES + (chip ? 1 : 0)) lentas.push(`${t.titulo}: ${toques} toques`);
    if (t.accion[0] === 'm') { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } else { await page.tap('.acomp [data-a="acomp-fin"]'); await page.waitForTimeout(150); }
    if (!(await limpio())) { sinSalida.push(t.titulo); await page.reload(); await page.waitForTimeout(600); }
    filas.push([nombre, t.titulo, toques, t.accion[0] === 'm' ? 'Formulario con los pasos arriba y el primer campo listo' : `Pantalla ${t.accion[2].replace('Ir a ', '')} con los pasos arriba`]);
  }
  ok(!sinPasos.length, `${rol}: sus ${tareas.length} tareas tienen pasos y porqué, y al hacerlas los pasos siguen a la vista ${sinPasos.join('; ')}`);
  ok(!lentas.length, `${rol}: cada tarea se alcanza en ${MAX_TOQUES} toques o menos desde cualquier pantalla ${lentas.join('; ')}`);
  ok(!sinSalida.length, `${rol}: de cada tarea se sale con Escape o con «Ocultar los pasos», sin quedar atrapado ${sinSalida.join('; ')}`);
  // 4. cada pantalla del rol: título, para qué sirve y ayuda
  const vistas = await page.evaluate(async () => { const v = [], ir = async h => { location.hash = h; await new Promise(r => setTimeout(r, 120)); };
    for (const g of [...document.querySelectorAll('#nav a')].map(a => a.getAttribute('href').slice(1))) { await ir(g); for (const k of [g, ...[...document.querySelectorAll('#sub a')].map(a => a.getAttribute('href').slice(1))]) if (!v.includes(k)) v.push(k); } return v; });
  const flojas = [];
  for (const v of vistas) {
    await page.goto('http://tesoreria.local/#' + v); await page.waitForTimeout(200);
    if (!(await txt('#view h1'))) flojas.push(v + ': sin título');
    await page.tap('#ayuda'); await page.waitForTimeout(220);
    if (palabras(await txt('#md .lead')) < 4 || !(await page.$('#md [data-a="recorrido"]'))) flojas.push(v + ': la ayuda no dice para qué sirve');
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  ok(!flojas.length, `${rol}: sus ${vistas.length} pantallas tienen título y una ayuda que dice para qué sirven ${flojas.join('; ')}`);
  ok(!errores.length, `${rol}: sin errores de JavaScript ${errores.join(' | ')}`);
  await ctx.close();
}
await browser.close();
if (process.argv[3]) fs.writeFileSync(process.argv[3], ['| Rol | Tarea | Toques | Dónde queda |', '|---|---|---|---|', ...filas.map(f => `| ${f.join(' | ')} |`)].join('\n') + '\n');
console.log(fallas ? `\nFALLARON ${fallas}` : `\nExperiencia: ${ROLES.length} roles y ${filas.length} tareas verificadas, todo bien`); process.exit(fallas ? 1 : 0);

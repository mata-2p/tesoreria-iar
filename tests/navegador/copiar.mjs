// Copiar y pegar dentro de un diálogo, en un navegador real y a tamaño de computador. Nada de esto puede cerrarlo ni borrar lo escrito:
// marcar un texto y soltar el mouse afuera, irse a otra ventana a copiar y volver, o copiar con el teclado.
// Uso: node tests/navegador/copiar.mjs <carpeta web> [--motor=webkit]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/copiar.mjs <carpeta web>'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), MOTOR = process.argv.includes('--motor=webkit') ? webkit : chromium;
const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/tesorero.json', import.meta.url)));
const persona = fx.tables.personas.find(p => p.nombre === 'Aportante Ejemplo');
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await MOTOR.launch();
async function abrir() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)};`);
  const page = await ctx.newPage(); page.preguntas = 0; page.on('dialog', d => { page.preguntas++; d.dismiss(); });
  await page.goto('https://tesoreria.local/#personas'); await page.waitForTimeout(800); return { ctx, page };
}
const abierto = page => page.evaluate(() => document.querySelector('#ov').classList.contains('on'));
const modal = async (page, id) => { await page.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'm'; b.dataset.id = id; document.querySelector('#view').append(b); b.click(); }, id); await page.waitForTimeout(300); };
const editar = async page => { await modal(page, 'persona:' + persona.id); await page.click('#md [data-a="persona-editar"]'); await page.waitForTimeout(300); await page.evaluate(() => document.querySelectorAll('#md details').forEach(d => { d.open = true; })); await page.waitForTimeout(100); };
// Marca un texto desde adentro y suelta el mouse fuera del diálogo, a la izquierda.
async function marcarYSoltarAfuera(page, sel) {
  const r = await page.locator(sel).first().boundingBox(), d = await page.locator('#md').boundingBox(), y = r.y + r.height / 2;
  await page.mouse.move(r.x + Math.min(r.width - 6, 160), y); await page.mouse.down(); await page.mouse.move(r.x + 4, y, { steps: 5 }); await page.mouse.move(d.x - 60, y, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
}
{ const { ctx, page } = await abrir(); await modal(page, 'persona:' + persona.id);
  await marcarYSoltarAfuera(page, '#md .dl dd'); ok(await abierto(page), 'ver una ficha: marcar un dato y soltar el mouse afuera no la cierra'); await ctx.close(); }
{ const { ctx, page } = await abrir(); await editar(page);
  const campo = '#md form input:not([type=hidden]):visible'; ok(await page.locator(campo).count() > 2, 'la ficha se abre para editar');
  await marcarYSoltarAfuera(page, campo); ok(await abierto(page) && !page.preguntas, 'editar la ficha sin cambios: marcar un campo y soltar afuera no la cierra');
  if (!await abierto(page)) await editar(page);
  await page.fill('#md [name=cargo]', 'Texto a medio escribir'); await marcarYSoltarAfuera(page, '#md [name=cargo]');
  ok(await abierto(page) && !page.preguntas && await page.inputValue('#md [name=cargo]') === 'Texto a medio escribir', 'con cambios: tampoco la cierra ni pregunta, y lo escrito sigue ahí');
  // ir a otra ventana a copiar y volver: el cliente de Supabase avisa de nuevo la sesión y la app recarga sus datos
  await page.evaluate(() => { document.activeElement?.blur(); window.__AUTH('SIGNED_IN'); }); await page.waitForTimeout(800);
  ok(await abierto(page) && await page.inputValue('#md [name=cargo]') === 'Texto a medio escribir', 'volver desde otra ventana con cambios: sigue abierta y con lo escrito');
  await page.keyboard.press('Control+A'); await page.keyboard.press('Control+C'); await page.waitForTimeout(150); ok(await abierto(page), 'copiar con el teclado no la cierra'); await ctx.close(); }
{ const { ctx, page } = await abrir(); await editar(page);
  await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('#md [name=cargo]').value = 'Puesto por el navegador'; window.__AUTH('SIGNED_IN'); }); await page.waitForTimeout(800);
  ok(await abierto(page), 'volver desde otra ventana sin cambios: sigue abierta');
  ok(await page.inputValue('#md [name=cargo]') === 'Puesto por el navegador', 'y no se vuelve a dibujar un formulario que la persona tiene al frente'); await ctx.close(); }
{ const { ctx, page } = await abrir(); await modal(page, 'persona:' + persona.id);
  await page.evaluate(() => getSelection().selectAllChildren(document.querySelector('#md .dl dd'))); const antes = await page.evaluate(() => String(getSelection()));
  await page.evaluate(() => window.__AUTH('SIGNED_IN')); await page.waitForTimeout(800);
  ok(antes && await page.evaluate(() => String(getSelection())) === antes, 'el texto marcado sigue marcado cuando la app actualiza sus datos'); await ctx.close(); }
{ const { ctx, page } = await abrir(); await modal(page, 'persona:' + persona.id);
  const d = await page.locator('#md').boundingBox(); await page.mouse.click(d.x - 60, d.y + 120); await page.waitForTimeout(200);
  ok(!await abierto(page), 'un toque afuera, de verdad, sí la cierra');
  await editar(page); await page.fill('#md [name=cargo]', 'x'); const e = await page.locator('#md').boundingBox(); await page.mouse.click(e.x - 60, e.y + 120); await page.waitForTimeout(200);
  ok(page.preguntas === 1 && await abierto(page), 'y con cambios pregunta antes'); await ctx.close(); }
await browser.close();
console.log(fallas ? `Copiar: ${fallas} FALLARON` : 'Copiar: todo bien');
process.exit(fallas ? 1 : 0);

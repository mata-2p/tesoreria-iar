// Recorre la app en un navegador real con cada rol de prueba: saca capturas, mide accesibilidad con axe-core (WCAG 2.2 AA),
// busca contenido que se salga del ancho de la pantalla, pantallas que se alargan sin fin y junta los errores de JavaScript.
// Termina con error si encuentra algo.
// Uso: node tests/navegador/capturar.mjs <carpeta web> <carpeta salida> [roles separados por coma | todos]
//        [--anchos=320,768] [--esquema=dark] [--csp] [--sin-axe] [--sin-modales] [--datos=extremos|muchos] [--motor=webkit]
// Antes: tests/correr.sh, tests/navegador/muestra.sql y tests/navegador/exportar.py (ver LEEME.md).
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
import { extremar } from './extremos.mjs';
const require = createRequire(import.meta.url);
const pw = require('playwright');
const [,, WEB0, OUT, rolesArg, ...flags] = process.argv;
if (!WEB0 || !OUT) { console.error('Uso: node tests/navegador/capturar.mjs <carpeta web> <carpeta salida> [roles | todos] [opciones]'); process.exit(2); }
const WEB = path.resolve(WEB0);
if (!fs.existsSync(path.join(WEB, 'index.html'))) { console.error('No se encontró index.html en ' + WEB); process.exit(2); }
const ROLES = (rolesArg && rolesArg !== 'todos' ? rolesArg.split(',') : ['tesorero', 'aprobador', 'revisor', 'contador', 'receptor', 'aportante']);
const MODALES = !flags.includes('--sin-modales');
const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ico: 'image/x-icon', jpg: 'image/jpeg' };
fs.mkdirSync(OUT, { recursive: true });
const hallazgos = [], errores = [], desbordes = [], medidas = [], largos = [];
const ANCHOS = (flags.find(f => f.startsWith('--anchos=')) || '').slice(9).split(',').filter(Boolean).map(Number);
const ESQUEMA = (flags.find(f => f.startsWith('--esquema=')) || '').slice(10) || 'light';
const CSP = flags.includes('--csp') ? (fs.readFileSync(path.join(WEB, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/) || [])[1] : '';
// Con la política activa no se corre axe: axe agrega su propia hoja de estilos a la página, la política la bloquea y eso se contaría como un error de la app.
if (CSP && !flags.includes('--sin-axe')) { flags.push('--sin-axe'); console.log('Con --csp no se mide accesibilidad (axe choca con la política): corre esa medición aparte, sin --csp.'); }
const MOTOR = (flags.find(f => f.startsWith('--motor=')) || '').slice(8) || 'chromium';   // webkit = el motor de Safari
if (!pw[MOTOR]) { console.error('Motor desconocido: ' + MOTOR); process.exit(2); }
const EXTREMOS = flags.includes('--datos=extremos');     // textos y montos al máximo que acepta la base, y cada lista con cientos de filas
const MUCHOS = flags.includes('--datos=muchos');         // cada lista con cientos de filas y los textos como vienen: mide el largo de las pantallas
const datos = fx => EXTREMOS ? extremar(fx) : MUCHOS ? extremar(fx, 1000, { textos: false }) : fx;
// Ninguna pantalla ni diálogo mide más que esto, por muchos registros que haya: cerca de diez pantallas de teléfono.
// Una lista que crece con el uso va por páginas (lista() en web/app.js); si alguien agrega una que no, esta medida lo delata.
// Con textos al máximo no se mide: ahí cada fila ocupa varias veces lo normal y la cifra no dice nada del diseño.
const LARGO_MAX = 8000;
const TOPE_CAPTURA = 30000;                              // el motor de Safari no captura imágenes de más de 32.767 px por lado
const CSS_EXTRA = (flags.find(f => f.startsWith('--css=')) || '').slice(6);
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
async function abrir(browser, fx, vp, esquema) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, locale: 'es-CL', timezoneId: 'America/Santiago', colorScheme: esquema || ESQUEMA, hasTouch: vp.width < 600, isMobile: vp.width < 600 });
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'tesoreria.local') return route.abort();
    let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p);
    if (!f.startsWith(path.resolve(WEB)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: 'no' });
    const headers = CSP && p === '/index.html' ? { 'content-security-policy': CSP } : {};
    route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f), headers });
  });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)};`);
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push(String(e).slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error' && (/Content Security Policy|Refused to/.test(m.text()) || !/Failed to load resource|net::ERR/.test(m.text()))) errores.push('console: ' + m.text().slice(0, 300)); });
  return { ctx, page };
}
async function medir(page, etiqueta, archivo, opts = {}) {
  medidas.push(etiqueta);
  await page.waitForTimeout(120);
  if (CSS_EXTRA && !(await page.$('#css-extra'))) await page.addStyleTag({ content: fs.readFileSync(CSS_EXTRA, 'utf8') }).then(h => h.evaluate(n => { n.id = 'css-extra'; }));
  // desbordes: algo que se sale del ancho de la pantalla (fuera de los contenedores que se desplazan a propósito)
  const d = await page.evaluate(() => { const W = document.documentElement.clientWidth, fuera = [];
    for (const el of document.querySelectorAll('body *')) { if (el.closest('.scroll,nav,#toast,.sr,.skip') || !el.getClientRects().length) continue; const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) { if (![...fuera].some(f => f.el.contains(el))) fuera.push({ el, t: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''), x: Math.round(r.right - W), txt: (el.textContent || '').trim().slice(0, 50) }); } }
    return { pagina: document.documentElement.scrollWidth - W, fuera: fuera.slice(0, 6).map(({ t, x, txt }) => ({ t, x, txt })) }; });
  if (d.pagina > 1 || d.fuera.length) desbordes.push({ pantalla: etiqueta, ...d });
  const alto = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.querySelector('#ov.on')?.scrollHeight || 0));
  if (!EXTREMOS && alto > LARGO_MAX) largos.push({ pantalla: etiqueta, alto });
  if (archivo) await page.screenshot({ path: path.join(OUT, archivo), fullPage: true, ...(alto > TOPE_CAPTURA ? { clip: { x: 0, y: 0, width: page.viewportSize().width, height: TOPE_CAPTURA } } : {}) });
  if (opts.sinAxe || flags.includes('--sin-axe')) return;
  await page.evaluate(AXE + ';0');
  const r = await page.evaluate(async tags => { const r = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] }); return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 40).map(n => ({ t: n.target.join(' '), h: n.html.slice(0, 160), m: (n.any[0] || n.all[0] || n.none[0] || {}).message })) })); }, TAGS);
  for (const v of r) hallazgos.push({ pantalla: etiqueta, ...v });
}
const browser = await pw[MOTOR].launch();
const VPS = ANCHOS.length ? Object.fromEntries(ANCHOS.map(w => ['w' + w, { width: w, height: w < 700 ? 780 : 900 }])) : { escritorio: { width: 1280, height: 860 }, movil: { width: 390, height: 844 } };
// pantallas sin sesión
for (const [vn, vp] of Object.entries(VPS)) {
  const anon0 = { tables: { config: { iglesia: 'Iglesia Ejemplo' } }, rpcs: JSON.parse(fs.readFileSync(new URL('./fixtures/tesorero.json', import.meta.url))).rpcs }, anon = datos(anon0);
  const { ctx, page } = await abrir(browser, anon, vp);
  await page.goto('http://tesoreria.local/'); await page.waitForTimeout(400);
  await medir(page, `ingreso/${vn}`, `ingreso-${vn}.png`);
  await page.goto('http://tesoreria.local/#resumen'); await page.waitForTimeout(400);
  await medir(page, `resumen-publico/${vn}`, `resumen-publico-${vn}.png`);
  await page.goto('http://tesoreria.local/#avance'); await page.waitForTimeout(400);
  await medir(page, `metas-publicas/${vn}`, `metas-publicas-${vn}.png`);
  await ctx.close();
}
for (const rol of ROLES) {
  const fx0 = JSON.parse(fs.readFileSync(new URL(`./fixtures/${rol}.json`, import.meta.url))), fx = datos(fx0);
  for (const [vn, vp] of Object.entries(VPS)) {
    const { ctx, page } = await abrir(browser, fx, vp);
    await page.goto('http://tesoreria.local/'); await page.waitForTimeout(700);
    // vistas: enlaces del menú y de la segunda fila
    const vistas = [];
    const grupos = await page.$$eval('#nav a', as => as.map(a => a.getAttribute('href').slice(1)));
    for (const g of grupos) {
      await page.evaluate(h => { location.hash = h; }, g); await page.waitForTimeout(150);
      const subs = await page.$$eval('#sub a', as => as.map(a => a.getAttribute('href').slice(1)));
      for (const v of [g, ...subs]) if (!vistas.includes(v)) vistas.push(v);
    }
    for (const v of vistas) {
      await page.evaluate(h => { location.hash = h; }, v); await page.waitForTimeout(250);
      await medir(page, `${rol}/${v}/${vn}`, `${rol}-${v}-${vn}.png`);
      // estados de la pantalla que solo aparecen al usarla
      if (v === 'cierre' && await page.$('#cp')) {      // el mes en curso, abierto, con la lista de lo que falta para cerrarlo
        await page.evaluate(() => { const s = document.querySelector('#cp'); s.value = s.options[0].value; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(150);
        const rp = await page.$('#view [data-a="pendientes"]');
        if (rp) { await rp.click(); await page.waitForTimeout(250); await medir(page, `${rol}/cierre+pendientes/${vn}`, `${rol}-cierre-pendientes-${vn}.png`); }
      }
      const fl = await page.$('#view details.masf:not([open]) > summary');      // en el teléfono, los filtros de una lista a la vista
      if (fl) { await fl.click(); await page.waitForTimeout(150); await medir(page, `${rol}/${v}+filtros/${vn}`, `${rol}-${v}-filtros-${vn}.png`); }
      const sg = await page.$('#view .pag button:not([aria-disabled]):last-child');   // la página siguiente de la primera lista con páginas
      if (sg) { await sg.click(); await page.waitForTimeout(v === 'bitacora' ? 400 : 150); await medir(page, `${rol}/${v}+pagina2/${vn}`, `${rol}-${v}-pagina2-${vn}.png`); }
      if (!MODALES || !(vn === 'movil' || (ANCHOS.length && vp.width === Math.min(...ANCHOS)))) continue;
      // diálogos alcanzables desde esta vista (uno por tipo)
      const ids = await page.$$eval('#view [data-a="m"]', bs => { const v = new Map(); for (const b of bs) { const k = (b.dataset.id || '').split(':')[0]; if (!v.has(k)) v.set(k, b.dataset.id); } return [...v.values()].slice(0, 14); });
      for (const id of ids) {
        const b = await page.$(`#view [data-a="m"][data-id="${id}"]`); if (!b) continue;
        try { await b.click({ timeout: 1500 }); } catch { continue; }
        await page.waitForTimeout(200);
        if (await page.$('#ov.on')) { const k = id.split(':')[0]; await medir(page, `${rol}/${v}/dialogo:${k}/${vn}`, `${rol}-${v}-dlg-${k}-${vn}.png`); await page.evaluate(() => window.__t?.closeM?.()); await page.keyboard.press('Escape'); await page.waitForTimeout(120); }
      }
      // el recorrido guiado de primera vez, abierto en su primera parada
      const rc = await page.$('#view .bienvenida [data-a="recorrido"]');
      if (rc) { try { await rc.click({ timeout: 1500 }); await page.waitForTimeout(300); if (await page.$('.rec')) { await medir(page, `${rol}/${v}/recorrido/${vn}`, `${rol}-${v}-recorrido-${vn}.png`); await page.keyboard.press('Escape'); await page.waitForTimeout(200); } } catch { } }
      // la ayuda de esta pantalla (botón «Ayuda» del encabezado)
      const ay = await page.$('#ayuda:not([hidden])');
      if (ay) { try { await ay.click({ timeout: 1500 }); await page.waitForTimeout(200); if (await page.$('#ov.on')) { await medir(page, `${rol}/${v}/dialogo:ayuda/${vn}`, `${rol}-${v}-dlg-ayuda-${vn}.png`); await page.keyboard.press('Escape'); await page.waitForTimeout(150); } } catch { } }
    }
    if (rol === ROLES[0] && vn === 'escritorio') fs.writeFileSync(path.join(OUT, 'vistas.json'), JSON.stringify(vistas));
    await ctx.close();
  }
}
await browser.close();
// resumen por regla
const porRegla = {};
for (const h of hallazgos) { const r = (porRegla[h.id] ||= { impacto: h.impact, ayuda: h.help, nodos: 0, pantallas: new Set(), ejemplos: [] }); r.nodos += h.nodes.length; r.pantallas.add(h.pantalla); for (const n of h.nodes) if (r.ejemplos.length < 4 && !r.ejemplos.some(e => e.h === n.h)) r.ejemplos.push(n); }
const resumen = Object.entries(porRegla).map(([id, r]) => ({ id, impacto: r.impacto, ayuda: r.ayuda, nodos: r.nodos, pantallas: r.pantallas.size, ejemplos: r.ejemplos })).sort((a, b) => b.nodos - a.nodos);
fs.writeFileSync(path.join(OUT, 'axe.json'), JSON.stringify({ resumen, hallazgos, errores, desbordes, largos }, null, 1));
const pant = new Set(hallazgos.map(h => h.pantalla));
console.log(`Capturas en ${OUT}. Reglas incumplidas: ${resumen.length}; elementos: ${resumen.reduce((s, r) => s + r.nodos, 0)}; pantallas con hallazgos: ${pant.size}; errores de script: ${errores.length}`);
for (const r of resumen) console.log(` ${r.impacto.padEnd(8)} ${r.id.padEnd(34)} ${String(r.nodos).padStart(4)} elementos en ${String(r.pantallas).padStart(3)} pantallas · ${r.ayuda}`);
if (errores.length) console.log('Errores:', [...new Set(errores)].slice(0, 8));
console.log(`Pantallas con algo fuera del ancho: ${desbordes.length}`);
for (const d of desbordes.slice(0, 25)) console.log('  ', d.pantalla, 'página +' + d.pagina + 'px', JSON.stringify(d.fuera.slice(0, 3)));
if (!medidas.some(m => /^(tesorero|aprobador|revisor|contador|receptor|secretario|aportante|recien)\//.test(m))) { console.log('No se recorrió ninguna pantalla con sesión: revisa los datos de tests/navegador/fixtures.'); process.exit(1); }
console.log(EXTREMOS ? 'Largo de las pantallas: no se mide con textos al máximo (usa --datos=muchos).' : `Pantallas de más de ${LARGO_MAX} px de alto: ${largos.length}`);
for (const l of largos.sort((a, b) => b.alto - a.alto).slice(0, 25)) console.log('  ', l.pantalla, l.alto + ' px');
console.log(`Pantallas y diálogos revisados: ${medidas.length}`);
process.exit(resumen.length || errores.length || desbordes.length || largos.length ? 1 : 0);

// Verificación de experiencia: cada rol entra por primera vez, en un teléfono, y hace lo suyo de principio a fin.
// No mira si el código está bien, sino si la persona llega: que la bienvenida sea corta, que el recorrido muestre bloques reales,
// que cada tarea de su rol se alcance en pocos toques con los pasos a la vista, que cada pantalla tenga ayuda y que nada deje a la persona sin salida.
// Además recorre el primer día de una tesorería recién instalada, sin nada registrado: así la ve quien la instala.
// Uso: node tests/navegador/experiencia.mjs <carpeta web> [archivo de resumen .md] [--motor=webkit]   (antes: tests/navegador/preparar.sh)
// --motor=webkit usa el motor de Safari, el de los iPhone. Sin la opción usa Chromium (Chrome, Edge y Android).
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
import { ROLES_GUIA, procesosDe, rolesDeGuia } from '../../web/guia.js';
const require = createRequire(import.meta.url); const pw = require('playwright');
const MOTOR = (process.argv.find(a => a.startsWith('--motor=')) || '').slice(8) || 'chromium', RESUMEN = process.argv.slice(3).find(a => !a.startsWith('--'));
if (!pw[MOTOR]) { console.error('Motor desconocido: ' + MOTOR); process.exit(2); }
if (!process.argv[2]) { console.error('Uso: node tests/navegador/experiencia.mjs <carpeta web> [resumen.md]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const ROLES = ['contador', 'receptor', 'tesorero', 'secretario', 'aprobador', 'revisor', 'aportante'];
const RECIEN = 'recien';     // la tesorería recién instalada (tests/navegador/recien.sql)
const MAX_TOQUES = 3, MAX_PALABRAS_BIENVENIDA = 60, MAX_PALABRAS_PARADA = 28;
let fallas = 0; const filas = [];
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; return c; };
const palabras = t => (t || '').trim().split(/\s+/).filter(Boolean).length;
for (const rol of [...ROLES, RECIEN]) if (!fs.existsSync(new URL(`./fixtures/${rol}.json`, import.meta.url))) { console.error(`Falta tests/navegador/fixtures/${rol}.json. Corre antes tests/navegador/preparar.sh`); process.exit(2); }
const browser = await pw[MOTOR].launch();
for (const rol of [...ROLES, RECIEN]) {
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
  console.log(rol === RECIEN ? `\n== Primer día en una tesorería recién instalada (${nombre})` : `\n== ${nombre}`);
  // 1. primera visita
  const bv = await txt('.bienvenida');
  ok(bv.includes(ROLES_GUIA[roles[0]].titulo) && palabras(bv) <= MAX_PALABRAS_BIENVENIDA, `${rol}: la bienvenida nombra el rol y se lee de un vistazo (${palabras(bv)} palabras, máximo ${MAX_PALABRAS_BIENVENIDA})`);
  if (rol === RECIEN) {
    // Lo primero de quien instala es dejar lista la tesorería: la bienvenida, la lista de pasos y «Lo que te toca ahora» dicen lo mismo
    const toca = await txt('.toca'), pasos = await page.$$eval('[data-t="listo"] .pasos li', ls => ls.map(l => l.querySelector('a')?.getAttribute('href') || null));
    ok(bv.startsWith('Tus roles: Administrador técnico') && bv.includes(ROLES_GUIA.admin.frase), `${rol}: la bienvenida parte por lo que toca primero, dejar el sistema listo`);
    ok(pasos.length === 6 && pasos.every(Boolean), `${rol}: la lista «Para dejar lista la tesorería» muestra sus 6 pasos y cada uno lleva a donde se hace`);
    ok(toca.includes('Deja lista la tesorería: faltan 6 pasos') && !toca.includes('Estás al día'), `${rol}: «Lo que te toca ahora» no dice «Estás al día» mientras falten pasos → ${toca.slice(0, 80)}`);
    ok((await txt('#view')).includes('Nada pendiente.') && (await page.$$('#view .pend li')).length === 0, `${rol}: sin pendientes, Inicio lo dice en una frase en vez de mostrar nueve ceros`);
    await page.tap('.toca [data-a="ir"]'); await page.waitForTimeout(350);
    ok(page.url().endsWith(pasos[0]), `${rol}: el botón de «Lo que te toca ahora» lleva al primer paso pendiente (${pasos[0]})`);
    await page.goto('http://tesoreria.local/#inicio'); await page.waitForTimeout(350);
    await page.tap('.toca [data-a="guia"]'); await page.waitForTimeout(350);
    ok((await txt('#md h2')) === 'Dejar lista la tesorería' && (await page.$$('#md ol.pasos-n li')).length >= 3, `${rol}: «¿Cómo se hace?» muestra los pasos para dejar lista la tesorería`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  // 2. recorrido guiado: bloques reales, a la vista, con frases cortas
  await page.tap('.bienvenida [data-a="recorrido"]'); await page.waitForTimeout(350);
  const paradas = [], mal = [], lugares = new Set(); let saltarAlFinal = null;
  for (let k = 0; k < 9; k++) {
    const r = await page.evaluate(() => { const c = document.querySelector('.rec-caja'), f = document.querySelector('.rec-foco'); if (!c) return null; const a = c.getBoundingClientRect(), b = f.getBoundingClientRect();
      const s = document.querySelector('[data-rec=sig]').getBoundingClientRect();
      return { t: document.querySelector('#rec-t').textContent, x: document.querySelector('#rec-x').textContent, fin: document.querySelector('[data-rec=sig]').textContent === 'Listo',
        lugar: Math.round(a.right - s.right) + '/' + Math.round(s.width), saltar: document.querySelector('[data-rec=fin]').getClientRects().length > 0,
        visto: a.top >= 0 && a.bottom <= innerHeight + 1 && a.left >= 0 && a.right <= innerWidth + 1 && b.width > 20 && b.height > 20, tapa: b.height < innerHeight * 0.5 && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom) }; });
    if (!r) break; paradas.push(r.t); lugares.add(r.lugar); if (r.fin) saltarAlFinal = r.saltar; else if (!r.saltar) mal.push(`${r.t}: falta «Saltar el recorrido»`);
    if (!r.visto) mal.push(`${r.t}: no queda a la vista`); if (r.tapa) mal.push(`${r.t}: la explicación tapa el bloque`); if (palabras(r.x) > MAX_PALABRAS_PARADA) mal.push(`${r.t}: ${palabras(r.x)} palabras`);
    await page.tap('[data-rec=sig]'); await page.waitForTimeout(300); if (r.fin) break;
  }
  ok(paradas.length >= 3 && paradas.length <= 6 && paradas.at(-1) === 'Ayuda, siempre aquí' && !mal.length, `${rol}: el recorrido muestra ${paradas.length} bloques reales y termina en la ayuda (${paradas.join(' > ')}) ${mal.join('; ')}`);
  if (rol === RECIEN) ok(paradas.includes('Los pasos para empezar'), `${rol}: el recorrido muestra también los pasos para empezar`);
  ok(lugares.size === 1 && saltarAlFinal === false, `${rol}: el botón para seguir no cambia de lugar entre un paso y otro, y en el último solo queda «Listo» ${lugares.size > 1 ? [...lugares].join(' ≠ ') : ''}${saltarAlFinal ? ' (sigue a la vista «Saltar el recorrido»)' : ''}`);
  ok(await limpio() && !(await page.$('.bienvenida')), `${rol}: al terminar el recorrido la pantalla queda libre y la bienvenida no vuelve`);
  // 3. cada tarea de su rol: pocos toques, pasos a la vista, y salida
  const tareas = procesosDe(yo?.roles), lentas = [], sinPasos = [], sinSalida = [];
  for (const t of tareas) {
    await page.goto('http://tesoreria.local/#guia'); await page.waitForTimeout(250);                    // toque 1: Guía (pestaña junto a Inicio)
    const chip = await page.$(`.chipr[data-id="${t.roles.find(r => roles.includes(r))}"][aria-pressed="false"]`); let toques = 1;
    if (chip) { await chip.tap(); await page.waitForTimeout(220); toques++; }                            // solo quien tiene más de un rol
    const abierta = await page.$eval(`#proc-${t.id}`, d => d.open).catch(() => null);
    if (abierta === null) { sinPasos.push(t.titulo + ' (no aparece en la guía)'); continue; }
    if (!abierta) { await page.tap(`#proc-${t.id} summary`); await page.waitForTimeout(200); toques++; }  // abrir la tarea
    const pasos = (await page.$$(`#proc-${t.id} ol.pasos-n li`)).length;
    if (pasos < 3 || !(await txt(`#proc-${t.id}`)).includes('Por qué importa')) sinPasos.push(t.titulo);
    if (!t.accion) { filas.push([nombre, t.titulo, toques, 'Pasos en la guía (no tiene pantalla propia)']); continue; }
    await page.tap(`#proc-${t.id} [data-a="hacer"]`); await page.waitForTimeout(350); toques++;          // hacerla
    const enFormulario = t.accion[0] === 'm' ? await page.evaluate(() => !!document.querySelector('#ov.on #md form') && document.querySelectorAll('#md details.pasos-f[open] li').length >= 3 && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) : null;
    const enPantalla = t.accion[0] === 'v' ? page.url().endsWith('#' + t.accion[1]) && (await page.$$('.acomp ol.pasos-n li')).length >= 3 : null;
    if (!(enFormulario ?? enPantalla)) sinPasos.push(t.titulo + ' (al hacerla, los pasos no quedan a la vista)');
    if (toques > MAX_TOQUES + (chip ? 1 : 0)) lentas.push(`${t.titulo}: ${toques} toques`);
    if (t.accion[0] === 'm') { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } else { await page.tap('.acomp [data-a="acomp-fin"]'); await page.waitForTimeout(220); }
    if (!(await limpio())) { sinSalida.push(t.titulo); await page.reload(); await page.waitForTimeout(600); }
    filas.push([rol === RECIEN ? `Primer día (${nombre})` : nombre, t.titulo, toques, t.accion[0] === 'm' ? 'Formulario con los pasos arriba y el primer campo listo' : `Pantalla ${t.accion[2].replace('Ir a ', '')} con los pasos arriba`]);
  }
  ok(!sinPasos.length, `${rol}: sus ${tareas.length} tareas tienen pasos y porqué, y al hacerlas los pasos siguen a la vista ${sinPasos.join('; ')}`);
  ok(!lentas.length, `${rol}: cada tarea se alcanza en ${MAX_TOQUES} toques o menos desde cualquier pantalla ${lentas.join('; ')}`);
  ok(!sinSalida.length, `${rol}: de cada tarea se sale con Escape o con «Ocultar los pasos», sin quedar atrapado ${sinSalida.join('; ')}`);
  // 4. cada pantalla del rol: título, para qué sirve, ayuda, íconos con su palabra y nada roto a la vista
  const vistas = await page.evaluate(async () => { const v = [], ir = async h => { location.hash = h; await new Promise(r => setTimeout(r, 150)); };
    for (const g of [...document.querySelectorAll('#nav a')].map(a => a.getAttribute('href').slice(1))) { await ir(g); for (const k of [g, ...[...document.querySelectorAll('#sub a')].map(a => a.getAttribute('href').slice(1))]) if (!v.includes(k)) v.push(k); } return v; });
  const flojas = [], iconos = [], rotas = [];
  for (const v of vistas) {
    await page.goto('http://tesoreria.local/#' + v); await page.waitForTimeout(250);
    if (!(await txt('#view h1'))) flojas.push(v + ': sin título');
    const m = await page.evaluate(() => ({ solos: [...document.querySelectorAll('a,button')].filter(e => e.querySelector('.ico') && !e.textContent.trim() && !e.matches('.ctl-abrir')).length,   // el calendario dentro de un campo de fecha es parte del campo: tiene nombre, no palabra
      sinIcono: [...document.querySelectorAll('#nav a, #sub a')].filter(a => !a.querySelector('.ico')).map(a => a.textContent.trim()),
      raro: (document.querySelector('#view').innerText.match(/undefined|NaN|Invalid Date|\[object Object\]/) || [])[0] || '', texto: document.querySelector('#view').innerText.trim().length,
      ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      // si algo se sale, cuál: el elemento más profundo cuyo borde derecho pasa del ancho de la pantalla
      culpable: (() => { const fuera = [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && e.getClientRects().length);
        const e = fuera.find(x => !fuera.some(y => y !== x && x.contains(y))); if (e) return `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} «${(e.textContent || '').trim().slice(0, 60)}»`;
        // un texto que no se corta se sale de su caja sin que la caja se salga: se busca el texto mismo
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const r = document.createRange();
        const anchas = [...document.querySelectorAll('body *')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX === 'visible' && x.clientWidth > 0);
        const a = anchas.find(x => !anchas.some(y => y !== x && x.contains(y)));
        for (let n; (n = w.nextNode());) { r.selectNodeContents(n); if (r.getBoundingClientRect().right > innerWidth + 1 && n.parentElement.closest('[style*=overflow],.ctl-v') === null) return `texto en ${n.parentElement.tagName.toLowerCase()}.${n.parentElement.className} «${n.textContent.trim().slice(0, 60)}»`; }
        return a ? `contenido más ancho que ${a.tagName.toLowerCase()}.${typeof a.className === 'string' ? a.className : ''} (${a.scrollWidth} de ${a.clientWidth} px)` : ''; })() }));
    if (m.solos) iconos.push(`${v}: ${m.solos} ícono(s) sin palabra`); if (m.sinIcono.length) iconos.push(`${v}: sin ícono en el menú → ${m.sinIcono.join(', ')}`);
    if (m.raro) rotas.push(`${v}: se ve «${m.raro}»`); if (m.texto < 40) rotas.push(`${v}: pantalla casi en blanco`); if (m.ancho > 1) rotas.push(`${v}: se sale del ancho por ${m.ancho} px (${m.culpable || 'sin elemento visible'})`);
    await page.tap('#ayuda'); await page.waitForTimeout(250);
    if (palabras(await txt('#md .lead')) < 4 || !(await page.$('#md [data-a="recorrido"]'))) flojas.push(v + ': la ayuda no dice para qué sirve');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  ok(!flojas.length, `${rol}: sus ${vistas.length} pantallas tienen título y una ayuda que dice para qué sirven ${flojas.join('; ')}`);
  ok(!iconos.length, `${rol}: cada sección y cada pantalla del menú lleva su ícono, y ningún ícono va sin su palabra ${iconos.join('; ')}`);
  ok(!rotas.length, `${rol}: ninguna pantalla queda en blanco, muestra un dato roto o se sale del ancho${rol === RECIEN ? ', tampoco sin nada registrado' : ''} ${rotas.join('; ')}`);
  // 5. solo con el teclado: el tabulador recorre Inicio, el foco se ve en cada parada y nada lo tapa
  //    (en Safari, que el tabulador pase por los enlaces depende de un ajuste del sistema: se prueba en Chromium)
  if (MOTOR === 'chromium') {
    await page.goto('http://tesoreria.local/#inicio'); await page.waitForTimeout(300);
    const foco = { n: 0, sinMarco: [], tapado: [] };
    for (let k = 0; k < 30; k++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e), b = e.getBoundingClientRect();
        const marco = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || (e.matches('.segc input') && getComputedStyle(e.nextElementSibling).outlineStyle !== 'none');
        const x = Math.min(innerWidth - 1, Math.max(0, b.left + b.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, b.top + b.height / 2)), encima = document.elementFromPoint(x, y);
        return { t: (e.textContent || e.getAttribute('aria-label') || e.name || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30), marco, aLaVista: b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight, tapado: !!encima && !(e.contains(encima) || encima.contains(e)) }; });
      if (!r) continue; foco.n++; if (!r.marco) foco.sinMarco.push(r.t); if (!r.aLaVista || r.tapado) foco.tapado.push(r.t);
    }
    ok(foco.n >= 5 && !foco.sinMarco.length && !foco.tapado.length, `${rol}: con el tabulador, el foco se ve en las ${foco.n} paradas de Inicio y nada lo tapa ${foco.sinMarco.length ? 'sin marco: ' + foco.sinMarco.join(', ') : ''} ${foco.tapado.length ? 'tapado o fuera de la vista: ' + foco.tapado.join(', ') : ''}`);
  }
  ok(!errores.length, `${rol}: sin errores de JavaScript ${errores.join(' | ')}`);
  await ctx.close();
}
await browser.close();
if (RESUMEN) fs.writeFileSync(RESUMEN, ['| Rol | Tarea | Toques | Dónde queda |', '|---|---|---|---|', ...filas.map(f => `| ${f.join(' | ')} |`)].join('\n') + '\n');
console.log(fallas ? `\nFALLARON ${fallas} (motor ${MOTOR})` : `\nExperiencia: ${ROLES.length} roles, el primer día y ${filas.length} tareas verificadas en ${MOTOR}, todo bien`); process.exit(fallas ? 1 : 0);

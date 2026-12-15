// Controles propios de fecha y de lista de opciones (web/controles.js) en un navegador real:
// fecha en español día-mes-año, calendario (hoy marcado, saltos de mes y año, Hoy, Limpiar, teclado),
// lista con alto limitado, buscador sin tildes, teclado completo, y que el formulario siga recibiendo el valor.
// Uso: node tests/navegador/controles.mjs <carpeta web> [carpeta de capturas]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/controles.mjs <carpeta web> [capturas]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), FOTOS = process.argv[3] || '', STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MOTOR = process.argv.includes('--motor=webkit') ? webkit : chromium;
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/tesorero.json', import.meta.url)));
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await MOTOR.launch();
async function abrir(ancho = 390, esquema = 'light') {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, locale: 'en-US', timezoneId: 'America/Santiago', colorScheme: esquema });   // navegador en inglés: los controles igual van en español
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)};`);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e)));
  await page.goto('http://tesoreria.local/'); await page.waitForTimeout(700); return { ctx, page, errores };
}
const foto = async (page, n) => { if (FOTOS) await page.screenshot({ path: path.join(FOTOS, n + '.png') }); };
const hoyCL = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
const dmy = iso => iso.split('-').reverse().join('-');
const activo = page => page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, cls: a.className, d: a.dataset?.d || '', c: a.dataset?.c || '', txt: a.textContent.trim() }; });

{ // fecha en un formulario
  const { ctx, page, errores } = await abrir();
  await page.click('[data-a="m"][data-id="mov-nuevo"]'); await page.waitForTimeout(300);
  const t = page.locator('#md .ctl-fecha .ctl-txt').first(), nat = page.locator('#md .ctl-fecha input[type=date]').first();
  ok(await t.count() === 1 && await nat.count() === 1, 'el campo de fecha se ve como texto y el original sigue en el formulario');
  ok(await t.inputValue() === dmy(hoyCL), `la fecha se muestra día-mes-año aunque el navegador esté en inglés → ${await t.inputValue()}`);
  ok(await t.getAttribute('placeholder') === 'dd-mm-aaaa', 'el ejemplo del formato está en español');
  const lbl = await page.evaluate(() => { const t = document.querySelector('#md .ctl-fecha .ctl-txt'); return t.labels?.[0]?.textContent || ''; });
  ok(/Fecha/.test(lbl), 'la etiqueta del campo apunta al texto visible: ' + lbl);
  ok(await nat.getAttribute('tabindex') === '-1' && await nat.getAttribute('aria-hidden') === 'true', 'el campo original no se alcanza con el tabulador ni lo lee el lector de pantalla');
  await t.fill('3/2/2026'); await t.press('Tab'); await page.waitForTimeout(80);
  ok(await nat.inputValue() === '2026-02-03' && await t.inputValue() === '03-02-2026', 'escrito 3/2/2026 queda 03-02-2026 y el formulario recibe 2026-02-03');
  await t.fill('15122025'); await t.press('Tab'); await page.waitForTimeout(80);
  ok(await nat.inputValue() === '2025-12-15', 'también se puede escribir sin separadores: 15122025');
  await t.fill('31-02-2026'); await t.press('Tab'); await page.waitForTimeout(80);
  ok(await nat.inputValue() === '', 'una fecha que no existe (31 de febrero) no pasa al formulario');
  await page.click('#md form[data-f=mov] button:not([type=button])'); await page.waitForTimeout(200);
  const err = await page.evaluate(() => { const n = document.querySelector('#md .ctl-fecha input[type=date]'); return document.getElementById(n.id + '-err')?.textContent || ''; });
  ok(/día-mes-año/.test(err), 'al guardar, el aviso dice cómo escribir la fecha: ' + err);
  ok(await t.getAttribute('aria-invalid') === 'true' && await t.evaluate(x => x.closest('.ctl').nextElementSibling?.classList.contains('err-campo') || !!document.getElementById(x.getAttribute('aria-describedby')?.split(' ').find(i => i.endsWith('-err')))), 'el campo visible queda marcado y unido a su aviso');
  ok(await page.evaluate(() => document.activeElement.classList.contains('ctl-txt') || document.activeElement.classList.contains('ctl-btn')), 'el foco va al control visible del primer campo con error');

  // calendario
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.waitForTimeout(120);
  ok(await page.isVisible('.ctl-cal[role=dialog]'), 'el botón del calendario abre el calendario');
  const cab = await page.$$eval('.ctl-cal th', x => x.map(y => y.textContent).join(' '));
  ok(cab === 'lu ma mi ju vi sá do', 'la semana parte el lunes, en español: ' + cab);
  ok(await page.$eval('.ctl-cal .cal-dia.hoy', x => x.dataset.d) === hoyCL && await page.$eval('.ctl-cal .cal-dia.hoy', x => x.getAttribute('aria-current')) === 'date', 'hoy está marcado (y se anuncia como hoy)');
  await foto(page, 'calendario-telefono');
  let a = await activo(page); ok(a.d === hoyCL, 'el foco entra al día de hoy si no hay fecha elegida');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); a = await activo(page);
  ok(a.d === (() => { const d = new Date(hoyCL + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 8); return d.toISOString().slice(0, 10); })(), 'las flechas mueven el día (← un día, ↑ una semana)');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); a = await activo(page);
  ok(a.d === hoyCL, 'y no pasan de la fecha máxima del campo (aquí, hoy): ' + a.d);
  await page.keyboard.press('Shift+PageUp'); a = await activo(page);
  ok(a.d.slice(0, 4) === String(+hoyCL.slice(0, 4) - 1), 'Mayúscula + RePág salta un año atrás');
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  ok(!(await page.isVisible('.ctl-cal')) && await nat.inputValue() === a.d && await t.inputValue() === dmy(a.d), 'Enter elige el día, cierra y deja la fecha en el campo');
  ok((await activo(page)).cls.includes('ctl-abrir'), 'al cerrar, el foco vuelve al botón del calendario');
  ok(!(await page.$('#md .err-campo')) || !(await page.evaluate(() => { const n = document.querySelector('#md .ctl-fecha input[type=date]'); return !!document.getElementById(n.id + '-err'); })), 'al elegir una fecha válida el aviso de error se va');
  // saltar a otro año y mes con la cabecera
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.waitForTimeout(100);
  await page.click('.ctl-cal .cal-tit'); ok(await page.$$eval('.ctl-cal .cal-op', x => x.length) === 12, 'el título del mes abre los doce meses');
  await page.click('.ctl-cal .cal-tit'); ok((await page.$$eval('.ctl-cal .cal-op', x => x.map(y => y.textContent))).length === 12, 'el título del año abre doce años');
  await foto(page, 'calendario-anios');
  await page.click('.ctl-cal [data-c="dec-"]'); await page.click('.ctl-cal .cal-op[data-y="2014"]'); await page.click('.ctl-cal .cal-op[data-m="2"]');
  ok(/Marzo 2014/.test(await page.textContent('.ctl-cal .cal-tit')), 'en tres toques se llega a marzo de 2014');
  await page.click('.ctl-cal .cal-dia[data-d="2014-03-10"]'); await page.waitForTimeout(80);
  ok(await nat.inputValue() === '2014-03-10', 'se elige un día de otro año sin pasar mes por mes');
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.click('.ctl-cal [data-c="hoy"]'); await page.waitForTimeout(80);
  ok(await nat.inputValue() === hoyCL, '«Hoy» elige la fecha de hoy');
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.click('.ctl-cal [data-c="limpiar"]'); await page.waitForTimeout(80);
  ok(await nat.inputValue() === '' && await t.inputValue() === '', '«Limpiar» deja la fecha vacía');
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  ok(!(await page.isVisible('.ctl-cal')) && await page.isVisible('#md'), 'Escape cierra solo el calendario, no el formulario');
  // fecha máxima: no se elige un día futuro cuando el campo no lo permite
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.waitForTimeout(80);
  const max = await nat.getAttribute('max');
  if (max && max === hoyCL) ok(await page.$eval('.ctl-cal [data-c="mes+"]', () => true) && await page.evaluate(m => [...document.querySelectorAll('.ctl-cal .cal-dia')].filter(b => b.dataset.d > m).every(b => b.disabled), max), 'los días después de la fecha máxima no se pueden elegir');
  await page.keyboard.press('Escape');
  // archivo: botón en español y nombre de lo elegido
  ok(await page.textContent('#md .ctl-arch-btn') === 'Elegir fotos o PDF' && await page.textContent('#md .ctl-arch-nom') === 'Ningún archivo elegido', 'el adjunto dice «Elegir fotos o PDF» y «Ningún archivo elegido», no «Choose Files»');
  await page.setInputFiles('#md input[type=file]', { name: 'boleta-ferreteria.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([255, 216, 255, 217]) }); await page.waitForTimeout(80);
  ok(await page.textContent('#md .ctl-arch-nom') === 'boleta-ferreteria.jpg', 'al elegir un archivo se ve su nombre');
  ok(await page.$eval('#md input[type=file]', x => x.tabIndex >= 0 && !x.hasAttribute('aria-hidden')), 'el campo de archivo sigue alcanzándose con el teclado');
  const caja = await page.$eval('#md .ctl-fecha', x => x.getBoundingClientRect().height), otra = await page.$eval('#md input[name=monto]', x => x.getBoundingClientRect().height);
  ok(Math.abs(caja - otra) <= 1, `la fecha mide lo mismo de alto que un campo de texto (${caja} y ${otra} px)`);
  ok(!errores.length, 'sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
{ // lista de opciones con buscador: el filtro «Dónde» de la bitácora
  const { ctx, page, errores } = await abrir();
  await page.goto('http://tesoreria.local/#bitacora'); await page.waitForTimeout(700);
  if (await page.$('#view details.masf > summary')) await page.click('#view details.masf > summary');
  const b = page.locator('#lf-bitacora-donde-b');
  ok(await b.count() === 1, 'el filtro «Dónde» es un botón que abre una lista');
  const nb = await b.evaluate(x => ({ rol: x.getAttribute('role'), nombre: document.getElementById(x.getAttribute('aria-labelledby'))?.textContent.trim(), valor: x.textContent.trim() }));
  ok(nb.rol === 'combobox' && nb.nombre === 'Dónde' && nb.valor === 'Todo', 'se anuncia como lista para elegir, con su nombre y lo elegido: ' + JSON.stringify(nb));
  await b.click(); await page.waitForTimeout(120);
  ok(await page.isVisible('.ctl-lista [role=listbox]'), 'se abre la lista');
  const alto = await page.$eval('.ctl-lista', x => x.getBoundingClientRect().height), n = await page.$$eval('.ctl-lista [role=option]', x => x.length);
  ok(alto <= 400 && n > 10, `la lista no pasa de 400 px de alto aunque tenga ${n} opciones (${Math.round(alto)} px), y se desplaza`);
  ok(await page.$eval('.ctl-lista .ctl-ops', x => x.scrollHeight > x.clientHeight && getComputedStyle(x).overflowY === 'auto'), 'la lista tiene su propia barra de desplazamiento');
  ok(await page.isVisible('.ctl-lista .ctl-q'), 'con muchas opciones trae buscador');
  await foto(page, 'lista-buscador');
  await page.keyboard.type('categoria'); await page.waitForTimeout(80);
  const vis = await page.$$eval('.ctl-lista [role=option]', x => x.map(y => y.textContent));
  ok(vis.length === 1 && vis[0] === 'Categorías', 'el buscador encuentra «Categorías» escribiendo «categoria», sin tilde');
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  ok(await page.$eval('#lf-bitacora-donde', x => x.value) === 'categorias', 'Enter elige la opción y el filtro cambia');
  ok(/Categorías/.test(await page.textContent('#lf-bitacora-donde-b')), 'el botón muestra lo elegido');
  await page.locator('#lf-bitacora-donde-b').click(); await page.keyboard.type('zzz'); await page.waitForTimeout(60);
  ok(await page.isVisible('.ctl-lista .ctl-nada'), 'si nada coincide, lo dice');
  await page.keyboard.press('Escape'); await page.waitForTimeout(60);
  ok(!(await page.isVisible('.ctl-lista')) && (await activo(page)).cls.includes('ctl-btn'), 'Escape cierra la lista y el foco vuelve al botón');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60);
  ok(await page.isVisible('.ctl-lista'), 'la flecha abajo abre la lista desde el teclado');
  await page.mouse.click(5, 5); await page.waitForTimeout(60);
  ok(!(await page.isVisible('.ctl-lista')), 'un toque fuera cierra la lista');
  ok(!errores.length, 'sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
{ // lista corta: sin buscador, letras para saltar, y la etiqueta sigue funcionando
  const { ctx, page, errores } = await abrir(1280);
  await page.click('[data-a="m"][data-id="mov-nuevo"]'); await page.waitForTimeout(300);
  const sel = await page.$$eval('#md .ctl-sel', x => x.map(w => ({ n: w.querySelector('select').options.length, id: w.querySelector('button').id })));
  const corta = sel.find(s => s.n > 1 && s.n < 9);
  if (corta) {
    await page.click('#' + corta.id); await page.waitForTimeout(80);
    ok(!(await page.$('.ctl-lista .ctl-q')) && (await activo(page)).tag === 'UL', 'una lista corta no trae buscador: el foco queda en la lista');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    ok(!(await page.isVisible('.ctl-lista')), 'flechas y Enter eligen en una lista corta');
  }
  await foto(page, 'formulario-escritorio');
  const altos = await page.$$eval('#md .ctl-btn, #md .ctl-txt, #md input[name=monto]', x => [...new Set(x.map(y => Math.round(y.getBoundingClientRect().height)))]);
  ok(altos.length === 1, 'selectores, fechas y campos miden lo mismo de alto: ' + altos.join(', ') + ' px');
  ok(!errores.length, 'sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
{ // dirección web de la app, en Configuración
  const { ctx, page, errores } = await abrir(1280);
  await page.goto('http://tesoreria.local/#config'); await page.waitForTimeout(700);
  const lbl = await page.$$eval('form[data-f=config] label', x => x.map(y => y.textContent));
  ok(lbl.includes('Dirección web de la app') && !lbl.some(t => /pública/.test(t)), 'el campo se llama «Dirección web de la app»');
  const ay = await page.$eval('form[data-f=config] input[name=url]', x => document.getElementById(x.getAttribute('aria-describedby')?.split(' ')[0])?.textContent || '');
  ok(/recibo/.test(ay) && /metas/.test(ay) && ay.includes('http://tesoreria.local/'), 'la ayuda dice para qué sirve y cuál se usa si queda vacía: ' + ay.slice(0, 90));
  await page.click('[data-a="usar-url"]'); await page.waitForTimeout(60);
  ok(await page.inputValue('form[data-f=config] input[name=url]') === 'http://tesoreria.local/', '«Usar la dirección de esta pantalla» la escribe en el campo');
  const f = await page.$eval('form[data-f=config] .ctl-fecha .ctl-txt', x => x.value);
  ok(/^\d{2}-\d{2}-\d{4}$/.test(f), '«Inicio del registro oficial» se muestra día-mes-año: ' + f);
  await foto(page, 'configuracion');
  ok(!errores.length, 'sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
{ // oscuro
  const { ctx, page } = await abrir(390, 'dark');
  await page.click('[data-a="m"][data-id="mov-nuevo"]'); await page.waitForTimeout(300);
  await page.click('#md .ctl-fecha .ctl-abrir'); await page.waitForTimeout(100); await foto(page, 'calendario-oscuro');
  await page.keyboard.press('Escape'); await ctx.close();
}
await browser.close();
console.log(fallas ? `Controles: ${fallas} FALLARON` : 'Controles: todo bien');
process.exit(fallas ? 1 : 0);

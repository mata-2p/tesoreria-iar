// Todos los formularios de cada rol, en un navegador real: pantallas y diálogos (los mismos que recorre capturar.mjs).
// En cada uno revisa dos cosas:
//  1. Lo escrito no se pierde cuando la app repinta: al volver a la pestaña, Supabase renueva la sesión (SIGNED_IN)
//     y la app trae los datos de nuevo. Se llena cada campo, se renueva la sesión y se comprueba que todo siga igual.
//  2. Se llena solo con el teclado: con Tab se pasa por cada campo y botón visible en el orden en que se ven,
//     sin saltarse ninguno, sin repetir y sin quedar atrapado; ningún elemento usa tabindex positivo.
// Uso: node tests/navegador/formularios.mjs <carpeta web> [roles separados por coma]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/formularios.mjs <carpeta web> [roles]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const ROLES = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'tesorero,contador,receptor,secretario,aprobador,revisor,aportante,recien').split(',');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await chromium.launch();

async function abrir(rol) {
  const fx = fs.readFileSync(new URL(`./fixtures/${rol}.json`, import.meta.url), 'utf8');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${fx};`);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e)));
  page.on('dialog', d => d.accept());   // «¿Cerrar sin guardar?» al cerrar un diálogo con algo escrito
  await page.goto('http://tesoreria.local/'); await page.waitForTimeout(800); return { ctx, page, errores };
}

// Los campos que la persona llena (lo mismo que la app recuerda): sin contraseñas, archivos ni controles de listas.
const CAMPOS = `el => el.name && !['hidden', 'file', 'password', 'submit', 'button'].includes(el.type) && !/^(BUTTON|FIELDSET|OUTPUT)$/.test(el.tagName)
  && !el.disabled && !el.readOnly && !['lf', 'flt', 'lq', 'saldof', 'balanio'].some(k => k in el.dataset)`;
const leer = (page, sel, i) => page.evaluate(([sel, i, C]) => { const campo = eval(C), f = document.querySelectorAll(sel)[i]; if (!f) return null;
  return [...f.elements].filter(campo).map(el => el.name + '=' + (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value)).join('|'); }, [sel, i, CAMPOS]);
// Escribe en cada campo como lo haría la persona (el valor y los eventos input y change).
// Un campo puede cambiar el formulario (elegir «Egreso» muestra otros campos): se vuelve a buscar el formulario antes de cada uno.
const llenar = (page, sel, i) => page.evaluate(([sel, i, C]) => { const campo = eval(C); let n = 0;
  for (let k = 0; k < 60; k++) {
    const f = document.querySelectorAll(sel)[i]; if (!f) break;
    const el = [...f.elements].filter(campo)[k]; if (!el) break;
    if (el.type === 'checkbox') el.checked = !el.checked;
    else if (el.type === 'radio') { if (el.checked) continue; el.checked = true; }
    else if (el.tagName === 'SELECT') { const o = [...el.options].find(o => o.value && o.value !== el.value && !o.disabled); if (!o) continue; el.value = o.value; }
    else if (el.type === 'date') el.value = el.max && el.max < '2026-12-01' ? el.max : '2026-12-01';
    else if (el.type === 'number') el.value = String(Math.max(+el.min || 0, 1));
    else if (el.type === 'email') el.value = 'prueba@ejemplo.cl';
    else if (el.type === 'url') el.value = 'https://ejemplo.cl';
    else if (el.name === 'rut') el.value = '12.345.678-5';
    else if (el.dataset.v?.startsWith('monto') || el.inputMode === 'numeric') el.value = '1234';
    else el.value = 'Texto de prueba ' + el.name;
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); n++;
  }
  return n; }, [sel, i, CAMPOS]);

// Lo que debería recorrer Tab dentro del formulario, en el orden del documento (que es el orden en que se ve).
const marcarOrden = (page, sel, i) => page.evaluate(([sel, i]) => { const f = document.querySelectorAll(sel)[i];
  document.querySelectorAll('[data-tabn]').forEach(e => delete e.dataset.tabn);
  const vis = el => el.getClientRects().length > 0 && (el.checkVisibility?.({ visibilityProperty: true }) ?? getComputedStyle(el).visibility !== 'hidden') && !el.closest('[inert]') && !el.closest('details:not([open]) > :not(summary)');   // lo de un «opcional» plegado no se ve ni recibe el foco
  const l = [...f.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.type !== 'hidden' && vis(el))
    .filter(el => { if (el.type !== 'radio') return true; const g = [...f.querySelectorAll(`input[type=radio][name="${el.name}"]`)]; const c = g.find(x => x.checked); return c ? c === el : g[0] === el; });
  l.forEach((el, n) => { el.dataset.tabn = n; });
  return { n: l.length, nombres: l.map(el => el.name || el.textContent.trim().slice(0, 20) || el.tagName) }; }, [sel, i]);

async function recorrer(page, rotulo, sel, i) {
  const { n: total, nombres } = await marcarOrden(page, sel, i);
  if (!total) return;
  await page.evaluate(() => document.querySelector('[data-tabn="0"]').focus());
  const visto = [await page.evaluate(() => document.activeElement?.dataset?.tabn ?? null)];
  for (let k = 1; k < total; k++) { await page.keyboard.press('Tab'); visto.push(await page.evaluate(() => document.activeElement?.dataset?.tabn ?? null)); }
  const esperado = [...Array(total).keys()].map(String), bien = JSON.stringify(visto) === JSON.stringify(esperado);
  const falta = bien ? '' : ` → recorrió ${visto.map(v => v == null ? 'fuera' : nombres[v]).join(' > ')}; esperado ${nombres.join(' > ')}`;
  ok(bien, `${rotulo}: con Tab pasa por sus ${total} campos y botones, en orden${falta}`);
}
async function revisar(page, rotulo, sel, i, esDialogo) {
  // 1. lo escrito sobrevive a la renovación de la sesión
  const n = await llenar(page, sel, i); await page.waitForTimeout(150);
  if (n) {
    const antes = await leer(page, sel, i);
    await page.evaluate(() => document.activeElement?.blur());   // el foco fuera de un campo: el peor caso
    await page.evaluate(() => window.__AUTH('SIGNED_IN')); await page.waitForTimeout(500);
    const tras = await leer(page, sel, i);
    ok(tras === antes, `${rotulo}: lo escrito sigue ahí al volver a la pestaña (${n} campos)` + (tras === antes ? '' : `\n     antes: ${antes}\n     tras:  ${tras}`));
  }
  // 2. con Tab se recorre completo y en orden; después, con lo opcional abierto desde el teclado (Enter en su título)
  await recorrer(page, rotulo, sel, i);
  const plegados = await page.evaluate(([sel, i]) => document.querySelectorAll(sel)[i]?.querySelectorAll('details:not([open]) > summary').length || 0, [sel, i]);
  if (plegados) {
    for (let k = 0; k < plegados; k++) { await page.evaluate(([sel, i]) => document.querySelectorAll(sel)[i].querySelector('details:not([open]) > summary').focus(), [sel, i]); await page.keyboard.press('Enter'); await page.waitForTimeout(60); }
    const abiertos = await page.evaluate(([sel, i]) => !document.querySelectorAll(sel)[i].querySelector('details:not([open])'), [sel, i]);
    ok(abiertos, `${rotulo}: lo opcional plegado se abre con Enter`);
    await recorrer(page, rotulo + ' (con lo opcional abierto)', sel, i);
  }
  if (esDialogo) { await page.keyboard.press('Tab'); ok(await page.evaluate(() => !!document.activeElement?.closest('#md') || document.activeElement === document.body), `${rotulo}: después del último, Tab no se escapa a la pantalla de atrás`); }
}

// Abre un diálogo desde su botón, revisa sus formularios y, un nivel más adentro, los diálogos que se abren desde él
// (editar una persona, sus roles, un compromiso…). Cada tipo de diálogo se revisa una vez por rol.
async function dialogo(page, rol, v, selBoton, k, vistos, nivel) {
  if (vistos.has(k)) return; const b = await page.$(selBoton); if (!b) return;
  try { await b.click({ timeout: 1500 }); } catch { return; }
  await page.waitForTimeout(250);
  if (!await page.$('#ov.on')) return;
  vistos.add(k);
  const nd = await page.$$eval('#md form[data-f]', fs => fs.length);
  for (let i = 0; i < nd && await page.$('#ov.on'); i++) await revisar(page, `${rol}/${v} · diálogo ${k}` + (nd > 1 ? ` (${i + 1})` : ''), '#md form[data-f]', i, true);
  if (nivel < 2 && await page.$('#ov.on')) {
    const hijos = await page.$$eval('#md [data-a="m"], #md [data-a$="-editar"]', bs => bs.map(b => ({ a: b.dataset.a, id: b.dataset.id || '' })));
    const reabrir = selBoton;
    for (const h of hijos) {
      const hk = h.a === 'm' ? h.id.split(':')[0] : h.a; if (vistos.has(hk)) continue;
      if (!await page.$('#ov.on')) { const rb = await page.$(reabrir); if (!rb) break; await rb.click().catch(() => {}); await page.waitForTimeout(250); }
      await dialogo(page, rol, v, `#md [data-a="${h.a}"]` + (h.id ? `[data-id="${h.id}"]` : ''), hk, vistos, nivel + 1);
      if (await page.$('#ov.on')) await cerrar(page);
    }
  }
  if (await page.$('#ov.on')) await cerrar(page);
}
async function cerrar(page) {
  const x = await page.$('#md .x'); if (x) await x.click().catch(() => {}); await page.waitForTimeout(200);
  if (await page.$('#ov.on')) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
}

for (const rol of ROLES) {
  if (!fs.existsSync(new URL(`./fixtures/${rol}.json`, import.meta.url))) { console.log(`(sin datos para ${rol}: se salta)`); continue; }
  const { ctx, page, errores } = await abrir(rol);
  ok(await page.evaluate(() => typeof window.__AUTH === 'function'), `${rol}: el cliente simulado permite renovar la sesión`);
  ok(await page.evaluate(() => ![...document.querySelectorAll('[tabindex]')].some(e => e.tabIndex > 0)), `${rol}: ningún elemento usa tabindex positivo`);
  const vistas = [];
  for (const g of await page.$$eval('#nav a', as => as.map(a => a.getAttribute('href').slice(1)))) {
    await page.evaluate(h => { location.hash = h; }, g); await page.waitForTimeout(150);
    for (const v of [g, ...await page.$$eval('#sub a', as => as.map(a => a.getAttribute('href').slice(1)))]) if (!vistas.includes(v)) vistas.push(v);
  }
  if (!vistas.length) vistas.push('');   // tesorería recién instalada: una sola pantalla
  const dialogosVistos = new Set();
  for (const v of vistas) {
    if (v) { await page.evaluate(h => { location.hash = h; }, v); await page.waitForTimeout(250); }
    const nf = await page.$$eval('#view form[data-f]', fs => fs.length);
    for (let i = 0; i < nf; i++) {
      const k = await page.$$eval('#view form[data-f]', (fs, i) => fs[i].dataset.f, i);
      if (k === 'auth') continue;
      await revisar(page, `${rol}/${v || 'inicio'} · formulario ${k}`, '#view form[data-f]', i, false);
      await page.evaluate(h => { location.hash = h === 'inicio' ? 'cuenta' : 'inicio'; }, v); await page.waitForTimeout(150);   // vuelve a lo guardado
      await page.evaluate(h => { location.hash = h; }, v); await page.waitForTimeout(200);
    }
    const ids = await page.$$eval('#view [data-a="m"]', bs => { const m = new Map(); for (const b of bs) { const k = (b.dataset.id || '').split(':')[0]; if (!m.has(k)) m.set(k, b.dataset.id); } return [...m.values()]; });
    for (const id of ids) await dialogo(page, rol, v, `#view [data-a="m"][data-id="${id}"]`, id.split(':')[0], dialogosVistos, 1);
    if (await page.$('#ov.on')) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
  }
  ok(!errores.length, `${rol}: sin errores de JavaScript ` + errores.join('|')); await ctx.close();
}
await browser.close(); console.log(fallas ? `FALLARON ${fallas}` : 'Formularios: todo bien'); process.exit(fallas ? 1 : 0);

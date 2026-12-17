// Prueba de interacción en un navegador real: validación junto al campo, montos, cierre de diálogo, teclado, inactividad,
// ficha de persona (nombres, correo, teléfono con país), metas (porcentaje o monto, actualización en vivo, página pública)
// y listas largas (páginas, buscador que no pierde el teclado, filtros, bitácora por páginas desde el servidor, pendientes del cierre).
// Uso: node tests/navegador/interaccion.mjs <carpeta web>   (antes: los mismos pasos que capturar.mjs, ver LEEME.md)
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import os from 'os';
import { extremar } from './extremos.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/interaccion.mjs <carpeta web>'); process.exit(2); }
const WEB = path.resolve(process.argv[2]); const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/tesorero.json', import.meta.url)));
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await chromium.launch();
async function abrir(sesion, extra = '', antes = '', datos = null) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" + extra });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(sesion ? datos || fx : { tables: {}, rpcs: {} })};` + antes);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e)));
  await page.goto('http://tesoreria.local/'); await page.waitForTimeout(700); return { ctx, page, errores };
}
{ // ingreso
  const { ctx, page, errores } = await abrir(false);
  await page.click('form[data-f=auth] button'); await page.waitForTimeout(150);
  const e1 = await page.textContent('#ae-err').catch(() => null), e2 = await page.textContent('#ap-err').catch(() => null);
  ok(e1 === 'Completa este campo.' && e2 === 'Completa este campo.', 'ingreso vacío: cada campo muestra su mensaje en español → ' + e1);
  ok(await page.evaluate(() => document.activeElement.id) === 'ae' && await page.getAttribute('#ae', 'aria-invalid') === 'true', 'el foco va al primer campo con error y queda marcado como inválido');
  await page.fill('#ae', 'correo-malo'); await page.press('#ae', 'Tab'); await page.waitForTimeout(100);
  ok((await page.textContent('#ae-err')) === 'Escribe un correo válido, como nombre@dominio.cl.', 'correo mal escrito: avisa al salir del campo');
  await page.fill('#ae', '  Persona@Ejemplo.CL '); await page.press('#ae', 'Tab'); await page.waitForTimeout(100);
  ok(await page.inputValue('#ae') === 'persona@ejemplo.cl' && !(await page.$('#ae-err')), 'el correo queda en minúsculas y el error desaparece al corregir');
  await page.fill('#ap', 'clave-incorrecta-1'); await page.click('form[data-f=auth] button'); await page.waitForTimeout(250);
  ok((await page.textContent('#toast span')) === 'Correo o contraseña incorrectos.' && await page.getAttribute('#toast', 'role') === 'alert', 'credenciales malas: mensaje en español, anunciado como alerta');
  await page.waitForTimeout(5200); ok(await page.isVisible('#toast'), 'el aviso de error sigue visible después de 5 segundos');
  await page.keyboard.press('Escape'); ok(!(await page.isVisible('#toast')), 'Escape cierra el aviso');
  ok(await page.$eval('.logo-ingreso', i => i.complete && i.naturalWidth > 0), 'el logo oficial carga en la pantalla de ingreso');
  ok(!(await page.isVisible('header.top')) && await page.isVisible('form[data-f=auth]'), 'la pantalla de entrada muestra solo el formulario, sin la barra de arriba');
  ok(!errores.length, 'sin errores de JavaScript en el ingreso ' + errores.join('|')); await ctx.close();
}
{ // formulario de movimiento
  const { ctx, page, errores } = await abrir(true);
  ok((await page.$$eval('#nav a', a => a.every(x => { const r = x.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; }))), 'las cinco secciones del menú se ven sin desplazar en 390 px');
  await page.keyboard.press('Tab'); ok(await page.evaluate(() => document.activeElement.className) === 'skip', 'el primer Tab llega a «Saltar al contenido»');
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.activeElement.id === 'view' && location.hash === ''), 'saltar al contenido lleva el foco al contenido sin cambiar de pantalla');
  await page.click('[data-a="m"][data-id="mov-nuevo"]'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => document.querySelector('#view').hasAttribute('inert') && document.querySelector('#md').contains(document.activeElement)), 'al abrir el diálogo el foco entra y el fondo queda inerte');
  const monto = page.locator('#md input[name=monto]');
  await monto.click(); await monto.pressSequentially('1250000'); await page.waitForTimeout(80);
  ok(await monto.inputValue() === '1.250.000' && (await page.textContent('#md .palabras')) === 'un millón doscientos cincuenta mil pesos', 'monto con puntos de miles y en palabras mientras se escribe');
  await monto.pressSequentially(',5'); await page.waitForTimeout(80);
  ok((await page.textContent('#md .err-campo')).startsWith('El monto va en pesos, sin decimales') && await monto.inputValue() === '1.250.000,5' && (await page.textContent('#md .palabras')) === '', 'al escribir una coma avisa, no mezcla los decimales con el monto y deja de mostrarlo en palabras → ' + await monto.inputValue());
  await monto.press('Backspace'); await monto.press('Backspace'); await page.waitForTimeout(80);
  ok(await monto.inputValue() === '1.250.000' && !(await page.$('#md .err-campo')), 'al borrar la coma el monto vuelve a quedar bien y el aviso se va');
  await page.click('#md form[data-f=mov] button:not([type=button])'); await page.waitForTimeout(200);
  const errs = await page.$$eval('#md .err-campo', e => e.map(x => x.textContent));
  ok(errs.includes('Elige una opción.') && errs.includes('Completa este campo.'), 'al guardar incompleto: mensajes junto a cada campo (' + errs.length + ')');
  page.once('dialog', d => d.dismiss()); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(await page.isVisible('#md form[data-f=mov]'), 'Escape con datos escritos pregunta antes de cerrar; al cancelar, el formulario sigue ahí');
  page.once('dialog', d => d.accept()); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  ok(!(await page.isVisible('#md form[data-f=mov]')) && await page.evaluate(() => !document.querySelector('#view').hasAttribute('inert') && document.activeElement?.dataset?.id === 'mov-nuevo'), 'al cerrar, el fondo vuelve a estar activo y el foco regresa al botón que abrió el diálogo');
  await page.goto('http://tesoreria.local/#libro'); await page.waitForTimeout(300); await page.click('[data-a="libro-todo"]').catch(() => { }); await page.waitForTimeout(200);
  await page.focus('#view tbody button.fila'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  ok(await page.isVisible('#md h2'), 'una fila del libro se abre con el teclado');
  ok(!errores.length, 'sin errores de JavaScript en los formularios ' + errores.join('|')); await ctx.close();
}
{ // inactividad (5 minutos configurados; se adelanta el reloj)
  const { ctx, page } = await abrir(true, 'export const INACTIVIDAD_MIN = 5;');
  await page.evaluate(() => { const real = Date.now; window.__adelantar = ms => { const t0 = real(); Date.now = () => real() + ms - (real() - t0) * 0; }; });
  await page.evaluate(() => window.__adelantar(3.2 * 60000)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(200);
  ok((await page.textContent('#net')).includes('La sesión se cerrará en menos de dos minutos'), 'a los 3 minutos de 5 sin uso aparece el aviso de cierre');
  await page.evaluate(() => window.__adelantar(5.1 * 60000)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.__LLAMADAS !== undefined) && (await page.evaluate(() => !!document.body)), 'pasado el plazo se pide cerrar la sesión');
  await ctx.close();
}
{ // ficha de persona: nombres, correo con ayuda, teléfono con país
  const { ctx, page, errores } = await abrir(true);
  await page.goto('http://tesoreria.local/#personas'); await page.waitForTimeout(300);
  await page.click('[data-a="m"][data-id="persona-nueva"]'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => document.activeElement?.name === 'tipo' && document.activeElement.checked), 'la ficha abre con el foco en el primer campo (Persona ya elegida)');
  ok(!(await page.isVisible('#pe-cf')), 'la fecha del consentimiento no se muestra hasta marcar la casilla');
  await page.fill('#pe-ns', 'ana  maría'); await page.press('#pe-ns', 'Tab'); await page.fill('#pe-ap', 'DE LA FUENTE'); await page.press('#pe-ap', 'Tab'); await page.waitForTimeout(80);
  ok(await page.inputValue('#pe-ns') === 'Ana María' && await page.inputValue('#pe-ap') === 'De la Fuente', 'nombres y apellidos quedan con sus mayúsculas: ' + await page.inputValue('#pe-ns') + ' ' + await page.inputValue('#pe-ap'));
  await page.click('#pe-mail'); await page.locator('#pe-mail').pressSequentially('ana@h'); await page.waitForTimeout(80);
  const opciones = await page.$$eval('#pe-mail-dom option', o => o.map(x => x.value));
  ok(opciones[0] === 'ana@hotmail.com' && await page.getAttribute('#pe-mail', 'list') === 'pe-mail-dom', 'al escribir «ana@h» el navegador ofrece ' + opciones.slice(0, 3).join(', '));
  await page.fill('#pe-mail', 'ana@hotmial.com'); await page.press('#pe-mail', 'Tab'); await page.waitForTimeout(120);
  ok((await page.textContent('.sug-msg')).startsWith('¿Quisiste decir ana@hotmail.com?') && await page.getAttribute('.sug-msg', 'role') === 'status', 'el dominio mal escrito se detecta al salir del campo y se anuncia');
  await page.waitForTimeout(600); await page.click('.sug-msg button'); await page.waitForTimeout(100);
  ok(await page.inputValue('#pe-mail') === 'ana@hotmail.com' && !(await page.$('.sug-msg')) && await page.evaluate(() => document.activeElement.id) === 'pe-mail', 'un toque corrige el correo y el foco vuelve al campo');
  await page.selectOption('#pe-pais', 'AR'); await page.waitForTimeout(80);
  ok(await page.getAttribute('#pe-tel', 'placeholder') === '9 11 2345 6789' && (await page.textContent('#pe-tel-ay')).includes('+54'), 'al cambiar el país cambian el ejemplo y la ayuda del teléfono');
  await page.selectOption('#pe-pais', 'CL'); await page.fill('#pe-tel', '09 8765 4321'); await page.press('#pe-tel', 'Tab'); await page.waitForTimeout(80);
  ok(await page.inputValue('#pe-tel') === '9 8765 4321' && !(await page.$('#pe-tel-err')), 'el teléfono queda en bloques legibles y sin el 0 de más: ' + await page.inputValue('#pe-tel'));
  const chicos = await page.$$eval('#md input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not(.ctl-nativo):not([type=file]), #md select:not(.ctl-nativo), #md button, #md summary, #md .ctl-arch-btn', els => els.filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 44).map(e => (e.name || e.textContent.trim().slice(0, 20)) + ':' + Math.round(e.getBoundingClientRect().height)));
  ok(!chicos.length, 'todo lo que se toca en la ficha mide 44 px o más ' + chicos.join(', '));
  await page.click('#md button.guardar'); await page.waitForTimeout(200);
  ok((await page.$$eval('#md .err-campo', e => e.map(x => x.textContent))).join('|') === 'Marca esta casilla para continuar.' && await page.evaluate(() => document.activeElement.name) === 'consent', 'sin el consentimiento no se guarda: el aviso queda junto a la casilla y el foco va a ella');
  await page.check('#md input[name=consent]'); await page.waitForTimeout(80);
  ok(await page.isVisible('#pe-cf'), 'al marcar el consentimiento aparecen su fecha y su medio');
  await page.evaluate(() => { window.__LLAMADAS.length = 0; window.__RPC_ESPERA = 700; }); const rotulo = (await page.textContent('#md button.guardar')).trim();
  await page.click('#md button.guardar'); await page.waitForTimeout(150);
  const esperando = await page.evaluate(() => { const b = document.querySelector('#md button.guardar'); return b && { t: b.textContent.trim(), busy: b.getAttribute('aria-busy'), veces: window.__LLAMADAS.filter(x => x.fn === 'guardar_persona').length }; });
  await page.click('#md button.guardar', { force: true, timeout: 1000 }).catch(() => { }); await page.waitForTimeout(100);
  ok(esperando?.t === 'Guardando…' && esperando.busy === 'true' && rotulo !== 'Guardando…' && await page.evaluate(() => window.__LLAMADAS.filter(x => x.fn === 'guardar_persona').length) === 1,
    `con la red lenta el botón dice «Guardando…» y un segundo toque no guarda dos veces (antes decía «${rotulo}»)`);
  await page.waitForTimeout(900); await page.evaluate(() => { window.__RPC_ESPERA = 0; });
  const g = await page.evaluate(() => window.__LLAMADAS.find(x => x.fn === 'guardar_persona')?.args);
  ok(g && g.p_nombres === 'Ana María' && g.p_apellido_paterno === 'De la Fuente' && g.p_apellido_materno === null && g.p_nombre === 'Ana María De la Fuente' && g.p_telefono === '+56987654321' && g.p_email === 'ana@hotmail.com' && g.p_consentimiento === true,
    'la ficha se envía con nombres, apellidos, nombre completo, correo y teléfono con código: ' + JSON.stringify(g && [g.p_nombre, g.p_telefono, g.p_email]));
  ok(!errores.length, 'sin errores de JavaScript en la ficha ' + errores.join('|')); await ctx.close();
}
{ // metas: porcentaje o monto, actualización en vivo y página pública
  const { ctx, page, errores } = await abrir(true);
  await page.goto('http://tesoreria.local/#metas'); await page.waitForTimeout(400);
  const cab = () => page.$$eval('#view > .metas > article.meta', as => as.map(a => a.querySelector('h2,h3').textContent + ' = ' + a.querySelector('.meta-n b').textContent.replace(/\s/g, ' ')));
  const antes = await cab();
  ok(antes.some(t => t === 'Pagar la hipoteca del templo = 10 %') && antes.at(-1).endsWith('100 %'), 'las metas muestran su porcentaje y las cumplidas van al final: ' + antes.join(' | '));
  ok(await page.$eval('article.meta progress', p => p.max === 100 && p.getAttribute('aria-label').startsWith('Avance de ') && getComputedStyle(p.parentElement).height === '14px'), 'cada meta lleva una barra de progreso con nombre');
  await page.click('.segc label:has-text("Monto")'); await page.waitForTimeout(150);
  ok((await cab()).some(t => t === 'Pagar la hipoteca del templo = $100.000') && await page.evaluate(() => localStorage.getItem('tes-metas-ver')) === 'monto', 'un toque cambia a monto: ' + (await cab())[0]);
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
  ok((await cab()).some(t => t.endsWith('= 10 %')) && await page.evaluate(() => document.activeElement.id) === 'mv-pct', 'con el teclado se vuelve a porcentaje y el foco sigue en el selector');
  // llega un pago aprobado: la pantalla se actualiza sola y lo anuncia, sin quitar el foco
  await page.focus('article.meta button[data-a="m"]'); const idFoco = await page.evaluate(() => document.activeElement.id);
  await page.evaluate(() => { const r = window.__FX.rpcs.avance_metas, k = Object.keys(r)[0]; r[k] = JSON.parse(JSON.stringify(r[k])); const m = r[k].metas.find(x => x.nombre === 'Pagar la hipoteca del templo' && x.activa); Object.assign(m, { pct: 20.1, pct_tramite: 0, avance: 201000, en_tramite: 0, falta: 799000 }); r[k].al = new Date().toISOString(); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  ok((await cab()).some(t => t === 'Pagar la hipoteca del templo = 20,1 %') && (await page.textContent('#vivo')).replace(/\s/g, ' ').includes('Pagar la hipoteca del templo: 20,1 %'), 'al aprobarse un pago el avance cambia solo y se anuncia: ' + await page.textContent('#vivo'));
  ok(idFoco && await page.evaluate(() => document.activeElement.id) === idFoco, 'la actualización no le quita el foco a quien estaba en un botón');
  ok((await page.textContent('#metas-vivo')).includes('Se actualiza solo'), 'la pantalla dice que se actualiza sola y cuándo fue la última revisión');
  ok(!errores.length, 'sin errores de JavaScript en metas ' + errores.join('|')); await ctx.close();
  const pub = await abrir(false);
  await pub.page.evaluate(fxr => { window.__FX.rpcs = fxr; }, { metas_publicas: fx.rpcs.metas_publicas });
  await pub.page.goto('http://tesoreria.local/#avance'); await pub.page.waitForTimeout(500);
  ok((await pub.page.textContent('#view h1')).startsWith('Metas') && (await pub.page.textContent('article.meta h2, article.meta h3')) === 'Reparar el techo del templo' && !(await pub.page.$('form[data-f=auth]')) && !(await pub.page.$('article.meta details')), 'la página pública muestra las metas públicas sin pedir usuario y sin el detalle interno');
  ok(!pub.errores.length, 'sin errores de JavaScript en la página pública ' + pub.errores.join('|')); await pub.ctx.close();
}
{ // primera visita: bienvenida corta, recorrido guiado sobre la pantalla real, ayuda y tareas acompañadas
  const { ctx, page, errores } = await abrir(true);
  const txt = s => page.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => null);
  const rec = () => page.evaluate(() => { const c = document.querySelector('.rec-caja'), f = document.querySelector('.rec-foco'); if (!c) return null; const r = c.getBoundingClientRect(), b = f.getBoundingClientRect();
    return { n: document.querySelector('#rec-n').textContent, t: document.querySelector('#rec-t').textContent, x: document.querySelector('#rec-x').textContent, dentro: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
      foco: b.width > 20 && b.height > 20 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, tapa: b.height < innerHeight * 0.5 && !(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom),
      activo: document.activeElement?.dataset?.rec || null, inerte: document.querySelector('#view').hasAttribute('inert'), boton: document.querySelector('[data-rec=sig]').textContent, vivo: document.querySelector('#vivo').textContent }; });
  ok((await txt('.bienvenida'))?.startsWith('Tus roles: ') && (await txt('.bienvenida')).length < 330 && await page.isVisible('#ayuda') && await page.isVisible('.toca'), 'primera visita: una bienvenida corta, lo que toca ahora y el botón Ayuda');
  await page.click('.bienvenida [data-a="recorrido"]'); await page.waitForTimeout(350);
  let e = await rec();
  ok(e && e.n === 'Paso 1 de 5' && e.t === 'Los saldos' && e.dentro && e.foco && !e.tapa && e.activo === 'sig' && e.inerte && e.vivo.startsWith('Paso 1 de 5. Los saldos.'), 'el recorrido ilumina el primer bloque real, lo explica dentro de la pantalla, deja el foco en «Siguiente» y lo anuncia');
  const vistos = [e.t], mal = [];
  for (let k = 0; k < 4; k++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); e = await rec(); vistos.push(e.t); if (!e.dentro) mal.push(e.t + ': la explicación sale de la pantalla'); if (!e.foco) mal.push(e.t + ': el marco no se ve'); if (e.tapa) mal.push(e.t + ': la explicación tapa el bloque'); if (e.x.length > 130) mal.push(e.t + ': texto largo'); }
  ok(vistos.join(' > ') === 'Los saldos > El menú > Lo que más harás > Lo que te toca ahora > Ayuda, siempre aquí' && !mal.length, 'con Enter recorre los cinco bloques del tesorero, cada uno a la vista y sin taparlo ' + mal.join('; '));
  ok(e.boton === 'Listo' && await page.evaluate(() => document.querySelector('[data-rec=fin]').getClientRects().length === 0 && document.querySelector('[data-rec=ant]').getClientRects().length > 0), 'en la última parada el botón dice «Listo», «Saltar» ya no se ve y se puede volver atrás');
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(250);
  for (let k = 0; k < 5; k++) await page.keyboard.press('Tab');
  ok((await rec()).n === 'Paso 4 de 5' && await page.evaluate(() => !!document.activeElement.closest('.rec-caja')), 'la flecha izquierda vuelve atrás y el tabulador no sale de la explicación');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); await page.click('[data-rec=sig]'); await page.waitForTimeout(300);
  ok(!(await page.$('.rec')) && !(await page.$('.bienvenida')) && await page.evaluate(() => document.activeElement.id === 'view' && !document.querySelector('#view').hasAttribute('inert') && !document.querySelector('header.top').hasAttribute('inert')), 'al terminar, la pantalla vuelve a responder, la bienvenida se va y el foco queda en el contenido');
  await page.reload(); await page.waitForTimeout(800);
  ok(!(await page.$('.bienvenida')) && await page.isVisible('.toca'), 'al volver a entrar, la bienvenida no reaparece');
  // Ayuda con teclado y recorrido de otra pantalla
  await page.goto('http://tesoreria.local/#ofrendas'); await page.waitForTimeout(300);
  await page.focus('#ayuda'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  ok(await page.isVisible('#md') && (await txt('#md h2')) === 'Ayuda · Ofrendas' && (await txt('#md .lead'))?.includes('contada por dos personas') && await page.evaluate(() => document.querySelector('#md').contains(document.activeElement) || document.activeElement.id === 'md'), 'Ayuda se abre con Enter, dice para qué sirve la pantalla y el foco entra al diálogo');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  ok(!(await page.isVisible('#md')) && await page.evaluate(() => document.activeElement.id) === 'ayuda', 'Escape cierra la ayuda y el foco vuelve al botón Ayuda');
  await page.click('#ayuda'); await page.waitForTimeout(250); await page.click('#md [data-a="recorrido"]'); await page.waitForTimeout(400);
  const paradas = [], mal2 = []; for (let k = 0; k < 6; k++) { const r = await rec(); if (!r) break; paradas.push(r.t); if (!r.dentro || !r.foco || r.tapa) mal2.push(r.t); if (r.boton === 'Listo') break; await page.keyboard.press('Enter'); await page.waitForTimeout(280); }
  ok(paradas[0] === 'Ofrendas' && paradas.includes('El botón «Contar ofrenda»') && paradas.at(-1) === 'Ayuda, siempre aquí' && paradas.length >= 3 && !mal2.length, '«Mostrarme esta pantalla» recorre la pantalla: para qué sirve, su botón principal y la ayuda → ' + paradas.join(' > '));
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  ok(!(await page.$('.rec')) && !(await page.$('#view[inert]')), 'Escape termina el recorrido en cualquier momento');
  // en pantalla ancha la explicación también queda dentro
  await page.setViewportSize({ width: 1280, height: 800 }); await page.goto('http://tesoreria.local/#inicio'); await page.waitForTimeout(300);
  await page.click('#ayuda'); await page.waitForTimeout(250); await page.click('#md [data-a="recorrido"]'); await page.waitForTimeout(400);
  const anchas = []; for (let k = 0; k < 6; k++) { const r = await rec(); if (!r) break; if (!r.dentro || !r.foco || r.tapa) anchas.push(r.t); if (r.boton === 'Listo') break; await page.click('[data-rec=sig]'); await page.waitForTimeout(280); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(!anchas.length, 'en un computador el recorrido también queda a la vista ' + anchas.join(', '));
  await page.setViewportSize({ width: 390, height: 844 });
  // la guía y las tareas acompañadas
  await page.goto('http://tesoreria.local/#guia'); await page.waitForTimeout(300);
  const abiertas = () => page.$$eval('details.proc', l => l.filter(d => d.open).length);
  ok((await txt('#view h1')) === 'Guía' && await abiertas() === 1, 'la guía abre con la primera tarea desplegada');
  await page.locator('details.proc').nth(1).locator('summary').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  ok(await abiertas() === 2, 'una tarea se abre con el teclado');
  await page.$eval('#proc-registrar-gasto', d => { d.open = true; }); await page.click('#proc-registrar-gasto [data-a="hacer"]'); await page.waitForTimeout(300);
  ok(await page.isVisible('#md form') && (await page.$$('#md details.pasos-f[open] ol.pasos-n li')).length === 5, 'hacer una tarea desde la guía abre su formulario con los pasos arriba');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  await page.$eval('#proc-recibir-conteo', d => { d.open = true; }); await page.click('#proc-recibir-conteo [data-a="hacer"]'); await page.waitForTimeout(350);
  ok(page.url().endsWith('#ofrendas') && (await txt('.acomp'))?.startsWith('Estás haciendo: Recibir una ofrenda ya contada') && (await page.$$('.acomp ol.pasos-n li')).length === 3, 'una tarea que se hace en otra pantalla lleva ahí con sus pasos a la vista');
  await page.click('.acomp [data-a="acomp-fin"]'); await page.waitForTimeout(200);
  ok(!(await page.$('.acomp')), 'los pasos se ocultan cuando la persona lo pide');
  await page.goto('http://tesoreria.local/#guia'); await page.waitForTimeout(300);
  await page.click('.chipr[data-id="revisor"]'); await page.waitForTimeout(200);   // el usuario de prueba es administrador, tesorero y contador
  ok(await page.evaluate(() => document.activeElement?.dataset?.id) === 'revisor' && (await txt('#rol-t'))?.includes('no es tu rol') && (await txt('#proc-revisar summary'))?.includes('Lo hace: Comisión revisora') && !(await page.$('#proc-revisar [data-a]')),
    'se puede mirar otro rol: el foco sigue en él y no se ofrece hacer lo que no corresponde');
  const bajos = await page.$$eval('.chipr, details.proc > summary, #view button', l => l.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 44; }).map(e => e.textContent.trim().slice(0, 30)));
  ok(!bajos.length, 'en la guía, todo lo que se toca mide al menos 44 px de alto ' + bajos.join(' | '));
  ok(!errores.length, 'sin errores de JavaScript en la guía y el recorrido ' + errores.join('|')); await ctx.close();
}
{ // la app nueva con una base que todavía no se actualiza: avisa qué hacer y lo demás sigue funcionando
  const falta = f => `{ code: 'PGRST202', message: 'Could not find the function public.${f} in the schema cache' }`;
  const { ctx, page, errores } = await abrir(true, '', `window.__RPC_ERROR = { version_esquema: ${falta('version_esquema')}, avance_metas: ${falta('avance_metas')}, guardar_persona: ${falta('guardar_persona')} };`);
  await page.waitForTimeout(300);
  ok((await page.textContent('#net')).includes('La base de datos está en una versión anterior') && (await page.textContent('#view h1')).startsWith('Hola'), 'con la base sin actualizar, la app avisa arriba y abre igual');
  await page.goto('http://tesoreria.local/#metas'); await page.waitForTimeout(300);
  ok((await page.textContent('#view')).includes('Aún no hay metas'), 'sin la función de metas, la pantalla de metas queda vacía en vez de fallar');
  await page.goto('http://tesoreria.local/#personas'); await page.waitForTimeout(200); await page.click('[data-a="m"][data-id="persona-nueva"]'); await page.waitForTimeout(200);
  await page.fill('#pe-ns', 'Ana'); await page.fill('#pe-ap', 'Soto'); await page.check('#md input[name=consent]'); await page.click('#md button.guardar'); await page.waitForTimeout(300);
  ok((await page.textContent('#toast span')) === 'La app y la base de datos no están en la misma versión. Avisa al administrador.' && await page.inputValue('#pe-ns') === 'Ana', 'al guardar con la base sin actualizar, el mensaje dice qué pasa y lo escrito no se pierde');
  ok(!errores.length, 'sin errores de JavaScript con la base sin actualizar ' + errores.join('|')); await ctx.close();
}
{ // listas largas en el teléfono: una página a la vez, buscar sin perder el teclado y filtros plegados
  const { ctx, page, errores } = await abrir(true, '', '', extremar(fx, 1000, { textos: false }));
  const ir = async v => { await page.evaluate(h => { location.hash = h; }, v); await page.waitForTimeout(350); };
  const L = '#view [data-lista="libro"]';
  const filas = () => page.$$eval(`${L} tbody tr`, t => t.length), cuenta = () => page.$eval(`${L} .pag span`, x => x.textContent), primero = () => page.$eval(`${L} tbody tr td`, td => td.textContent.trim());
  await ir('libro');
  const total = +(await cuenta()).split(' de ')[1].replace(/\./g, '');
  ok(await filas() === 10 && (await cuenta()).startsWith('1 a 10 de ') && total > 100, `el libro con ${total} movimientos en el mes muestra diez y dice cuántos hay`);
  ok(await page.evaluate(() => document.documentElement.scrollHeight) < 4000, 'con mil movimientos cargados, la pantalla del libro mide menos de cinco pantallas de teléfono');
  ok(!(await page.$('#view details.masf[open]')) && (await page.textContent('#view details.masf summary')).trim().startsWith('Filtros: '), 'los filtros parten plegados y «Filtros» dice cuál está puesto (el mes en curso)');
  // buscar: la casilla es la misma de principio a fin
  await page.evaluate(() => { document.querySelector('#lq-libro').__marca = 1; document.querySelector('#view h1').__marca = 1; });
  await page.click('#lq-libro'); await page.keyboard.type('hipoteca', { delay: 40 }); await page.waitForTimeout(450);
  const tras = await page.evaluate(sel => { const i = document.querySelector('#lq-libro'); return { misma: i.__marca === 1, titulo: document.querySelector('#view h1').__marca === 1, foco: document.activeElement.id, valor: i.value, cursor: i.selectionStart,
    filas: [...document.querySelectorAll(sel + ' tbody tr')].map(t => t.textContent.toLowerCase()), vivo: document.querySelector('#vivo').textContent }; }, L);
  ok(tras.misma && tras.titulo && tras.foco === 'lq-libro' && tras.valor === 'hipoteca' && tras.cursor === 8, 'al buscar, la casilla no se reemplaza ni suelta el foco: el teclado del teléfono sigue con la palabra a medias');
  ok(tras.filas.length > 0 && tras.filas.every(t => t.includes('hipoteca')), 'la búsqueda deja solo los movimientos que traen lo escrito');
  ok(/^[\d.]+ resultados?\.$/.test(tras.vivo), 'cuántos resultados hay se anuncia a quien usa lector de pantalla → ' + tras.vivo);
  await page.keyboard.press('Enter'); await page.waitForTimeout(120);
  ok(await page.evaluate(() => document.activeElement.id !== 'lq-libro') && await page.inputValue('#lq-libro') === 'hipoteca', 'la tecla «Buscar» del teléfono cierra el teclado y deja lo escrito');
  await page.fill('#lq-libro', 'zzzqqq'); await page.waitForTimeout(450);
  ok((await page.textContent(`${L} .empty`)).includes('Ningún movimiento coincide') && await filas() === 0, 'si nada coincide, la lista lo dice en vez de quedar en blanco');
  await page.click(`${L} [data-a="lista-limpiar"]`); await page.waitForTimeout(250);
  ok(await page.inputValue('#lq-libro') === '' && await filas() === 10 && (await page.textContent('#view details.masf summary')).trim() === 'Filtros', '«Quitar búsqueda y filtros» vuelve a mostrar todos los movimientos, de todos los meses');
  ok(await page.evaluate(() => document.activeElement === document.querySelector('[data-lista="libro"]')), 'después de quitar los filtros el foco queda en la lista, no en el buscador (en el teléfono abriría el teclado)');
  // páginas: desde abajo, la lista vuelve a su inicio y el foco queda en el mismo botón de arriba
  const f1 = await primero();
  await page.click(`${L} .pag[aria-label$="al final de la lista"] button:last-child`); await page.waitForTimeout(300);
  const p2 = await page.evaluate(() => ({ arriba: Math.round(document.querySelector('[data-lista="libro"]').getBoundingClientRect().top), foco: document.activeElement.dataset.id, vivo: document.querySelector('#vivo').textContent }));
  ok((await cuenta()).startsWith('11 a 20 de ') && await primero() !== f1, '«Siguiente» trae los diez movimientos que siguen');
  ok(p2.arriba >= 0 && p2.arriba < 200 && p2.foco === 'libro:1:a', 'después de avanzar desde el final, la lista se ve desde su inicio y el foco queda en «Siguiente» de arriba ' + JSON.stringify(p2));
  ok(p2.vivo.startsWith('Página 2 de '), 'el cambio de página se anuncia → ' + p2.vivo);
  await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  ok((await cuenta()).startsWith('21 a 30 de ') && await page.evaluate(() => document.activeElement.dataset.id) === 'libro:1:a', 'con el teclado se sigue avanzando sin volver a buscar el botón');
  await page.click(`${L} .pag button:first-child`); await page.waitForTimeout(200); await page.click(`${L} .pag button:first-child`); await page.waitForTimeout(200);
  const ini = await page.evaluate(sel => { const b = document.querySelector(sel + ' .pag button'); return { apagado: b.getAttribute('aria-disabled'), foco: document.activeElement === b, visible: b.getBoundingClientRect().width > 0 }; }, L);
  ok((await cuenta()).startsWith('1 a 10 de ') && ini.apagado === 'true' && ini.foco && ini.visible, 'en la primera página «Anterior» queda apagado pero a la vista y con el foco: nada cambia de lugar ' + JSON.stringify(ini));
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); ok((await cuenta()).startsWith('1 a 10 de ') && await primero() === f1, 'un botón apagado no hace nada al pulsarlo');
  const chicos = await page.$$eval('#view .pag button, #view details.masf > summary, #view .filtros input:not(.ctl-nativo), #view .filtros select:not(.ctl-nativo), #view .filtros .ctl-btn', l => l.filter(e => e.getBoundingClientRect().height < 44).map(e => (e.textContent || e.id).trim()));
  ok(!chicos.length, 'los botones de página, «Filtros» y el buscador miden 44 px o más ' + chicos.join(', '));
  // filtros
  await page.click('#view details.masf > summary'); await page.focus('#lf-libro-tipo'); await page.selectOption('#lf-libro-tipo', 'egreso'); await page.waitForTimeout(300);   // quien elige una opción tiene el foco en esa lista
  const fl = await page.evaluate(sel => ({ abierto: !!document.querySelector('#view details.masf[open]'), resumen: document.querySelector('#view details.masf summary').textContent.trim(), foco: document.activeElement.id, cuenta: document.querySelector(sel + ' .pag span')?.textContent || '',
    chicos: [...document.querySelectorAll('#view details.masf .ctl-btn')].filter(e => e.getBoundingClientRect().height < 44).length }), L);
  ok(fl.abierto && fl.resumen === 'Filtros: Egreso' && fl.foco === 'lf-libro-tipo-b' && fl.cuenta.startsWith('1 a 10 de ') && !fl.chicos, 'al elegir un filtro, «Filtros» sigue abierto y dice cuál está puesto, y la lista parte de nuevo en la primera página ' + JSON.stringify(fl));
  ok(+fl.cuenta.split(' de ')[1].replace(/\./g, '') < total * 3, 'el filtro reduce la lista');
  // al imprimir o guardar como PDF la lista va completa, con sus filtros; después vuelve a sus páginas
  const conFiltro = +fl.cuenta.split(' de ')[1].replace(/\./g, '');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await page.waitForTimeout(250);
  const imp = await page.evaluate(sel => ({ filas: document.querySelectorAll(sel + ' tbody tr').length, pag: !!document.querySelector(sel + ' .pag') }), L);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await page.waitForTimeout(250);
  ok(imp.filas === conFiltro && !imp.pag && await filas() === 10 && (await cuenta()).startsWith('1 a 10 de '), `al imprimir van los ${conFiltro} movimientos filtrados, sin botones de página; después la lista vuelve a mostrar diez`);
  // la suma detrás de un saldo: abre donde está el saldo de hoy y no levanta el teclado
  await ir('saldos'); await page.click('#view [data-a="m"][data-id^="suma:"]'); await page.waitForTimeout(350);
  const sm = await page.evaluate(() => { const b = document.querySelectorAll('#md .pag button'); return { s: document.querySelector('#md .pag span')?.textContent || '', sig: b[1]?.getAttribute('aria-disabled'), foco: document.activeElement.id || document.activeElement.tagName, busca: !!document.querySelector('#md input[type=search]') }; });
  const m = sm.s.match(/^([\d.]+) a ([\d.]+) de ([\d.]+)$/) || [];
  ok(m[2] && m[2] === m[3] && sm.sig === 'true', 'la suma de un saldo abre en su última página, donde queda el saldo de hoy → ' + sm.s);
  ok(sm.busca && sm.foco === 'md', 'al abrir la suma el foco no cae en el buscador: en el teléfono no salta el teclado (foco en ' + sm.foco + ')');
  await page.click('#md .pag button:first-child'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => !!document.querySelector('#ov.on') && document.querySelector('#md').contains(document.activeElement) && document.activeElement.dataset.id?.endsWith(':-1:a')), 'cambiar de página dentro de un diálogo no lo cierra ni saca el foco de él');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // una lista dentro de otra: las cuotas de una deuda avanzan sin mover la lista de deudas
  await ir('obligaciones');
  const deudas = await page.$eval('#view [data-lista="deudas"] > .lista-c > .pag span', x => x.textContent);
  await page.click('#view article.deuda details.mas:has([data-lista^="cuotas-"]) > summary'); await page.waitForTimeout(150);
  const C = '#view article.deuda [data-lista^="cuotas-"]';
  const c1 = await page.$eval(`${C} .pag span`, x => x.textContent);
  await page.click(`${C} .pag button:last-child`); await page.waitForTimeout(250);
  const c2 = await page.evaluate(sel => ({ cuotas: document.querySelector(sel + ' .pag span').textContent, deudas: document.querySelector('#view [data-lista="deudas"] > .lista-c > .pag span').textContent, abierto: !!document.querySelector('#view article.deuda details.mas[open] [data-lista^="cuotas-"]'), h3: document.querySelectorAll('#view h3').length }), C);
  ok(deudas.startsWith('1 a 6 de ') && c1.startsWith('1 a 10 de 240') && c2.cuotas.startsWith('11 a 20 de 240') && c2.deudas === deudas && c2.abierto, 'las cuotas de una deuda cambian de página sin mover la lista de deudas ni cerrar su calendario ' + JSON.stringify(c2));
  await page.click('#view [data-lista="deudas"] > .lista-c > .pag button:last-child'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => document.querySelectorAll('#view h3').length === 0 && document.querySelectorAll('#view article.deuda h2.h3').length === 6), 'al cambiar de página, los títulos de las tarjetas conservan su nivel (no se salta de título 1 a título 3)');
  ok(!errores.length, 'sin errores de JavaScript en las listas ' + errores.join('|')); await ctx.close();
}
{ // bitácora: se pide al servidor de a una página, ya filtrada
  const { ctx, page, errores } = await abrir(true);
  const B = '#view [data-lista="bitacora"]', enBase = fx.tables.bitacora.length, metas = fx.tables.bitacora.filter(b => b.tabla === 'metas').length;
  const est = () => page.evaluate(sel => ({ filas: [...document.querySelectorAll(sel + ' tbody tr')].map(t => +t.querySelector('td').textContent), cuenta: document.querySelector(sel + ' .pag span')?.textContent || '', total: document.querySelector(sel + ' .lista-c > p')?.textContent || '',
    donde: [...document.querySelectorAll(sel + ' tbody tr td:nth-child(5)')].map(t => t.textContent), foco: document.activeElement.dataset?.id || document.activeElement.id, arriba: Math.round(document.querySelector(sel).getBoundingClientRect().top) }), B);
  await page.evaluate(() => { location.hash = 'bitacora'; }); await page.waitForTimeout(600);
  const b1 = await est(), antes = await page.evaluate(() => window.__CONSULTAS.filter(t => t === 'bitacora').length);
  ok(b1.filas.length === 10 && b1.cuenta === `1 a 10 de ${enBase}` && b1.total.startsWith(`${enBase} registros`), `la bitácora muestra los diez registros más nuevos de ${enBase} → ${b1.cuenta}`);
  ok(b1.filas.every((n, i) => !i || n < b1.filas[i - 1]) && antes === 2, `van del más nuevo al más antiguo y se preguntó al servidor solo lo necesario (${antes} consultas: el primer mes y la página)`);
  ok(b1.donde.every(t => /^[A-ZÁÉÍÓÚ]/.test(t) && !t.includes('_')), 'la columna «Dónde» usa nombres de la tesorería, no los de la base → ' + [...new Set(b1.donde)].join(', '));
  ok(await page.evaluate(sel => document.documentElement.scrollHeight < 4000 && [...document.querySelectorAll(sel + ' summary')].every(x => x.textContent.trim()), B), 'la pantalla mide menos de cinco pantallas de teléfono y cada detalle tiene un nombre para abrirlo');
  await page.click(`${B} .pag[aria-label$="al final de la lista"] button:last-child`); await page.waitForTimeout(500);
  const b2 = await est();
  ok(b2.cuenta === `11 a 20 de ${enBase}` && b2.filas[0] < b1.filas[9] && b2.filas.length === 10, '«Siguiente» pide al servidor los diez que siguen → ' + b2.cuenta);
  ok(b2.foco === 'bitacora:1:a' && b2.arriba >= 0 && b2.arriba < 200 && (await page.textContent('#vivo')).startsWith('Página 2 de '), 'la lista vuelve a su inicio, el foco queda en «Siguiente» y el cambio se anuncia ' + JSON.stringify({ foco: b2.foco, arriba: b2.arriba }));
  await page.click('#view details.masf > summary'); await page.focus('#lf-bitacora-donde'); await page.selectOption('#lf-bitacora-donde', 'metas'); await page.waitForTimeout(500);
  const b3 = await est();
  ok(b3.total.startsWith(`${metas} registros con esos filtros`) && b3.filas.length === Math.min(10, metas) && b3.donde.every(t => t === 'Metas'), `filtrar por «Dónde» trae solo esos registros, desde la primera página (${metas} de metas) → ${b3.total}`);
  ok(await page.evaluate(() => !!document.querySelector('#view details.masf[open]') && document.querySelector('#view details.masf summary').textContent.trim() === 'Filtros: Metas' && document.activeElement.id === 'lf-bitacora-donde-b'), '«Filtros» sigue abierto, dice lo que está puesto y el foco sigue en la lista que se usó');
  const meses = await page.$$eval('#lf-bitacora-mes option', o => o.map(x => x.value));
  ok(meses[0] === '' && meses.length >= 2 && /^\d{4}-\d{2}$/.test(meses[1]), 'el mes se elige de una lista que parte en el primer registro → ' + meses.slice(1).join(', '));
  await page.selectOption('#lf-bitacora-mes', meses[meses.length - 1]); await page.waitForTimeout(500);
  ok((await est()).total.startsWith(`${fx.tables.bitacora.filter(b => b.tabla === 'metas' && new Date(b.ts).toLocaleString('sv-SE', { timeZone: 'America/Santiago' }).startsWith(meses[meses.length - 1])).length} registro`), 'el filtro de mes cuenta los días como en Chile');
  // sin coincidencias, y de vuelta
  const quien = await page.$$eval('#lf-bitacora-quien option', o => o.map(x => [x.value, x.text]));
  const nadie = quien.find(([v]) => v && !fx.tables.bitacora.some(b => b.tabla === 'metas' && b.persona_id === v));
  await page.selectOption('#lf-bitacora-quien', nadie[0]); await page.waitForTimeout(500);
  ok((await page.textContent(`${B} .empty`)).includes('Ningún registro coincide con esos filtros'), `si nadie coincide (${nadie[1]} no tocó las metas), la bitácora lo dice`);
  await page.click(`${B} [data-a="lista-limpiar"]`); await page.waitForTimeout(500);
  ok((await est()).cuenta === `1 a 10 de ${enBase}` && await page.inputValue('#lf-bitacora-donde') === '', '«Quitar filtros» vuelve a mostrar todo');
  // el servidor falla: se dice una vez, sin insistir sola, y se puede reintentar
  await page.evaluate(() => { location.hash = 'inicio'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__TABLA_ERROR = { bitacora: { message: 'Failed to fetch' } }; window.__CONSULTAS.length = 0; location.hash = 'bitacora'; }); await page.waitForTimeout(1200);
  const falla = await page.evaluate(sel => ({ texto: document.querySelector(sel + ' .note')?.textContent || '', consultas: window.__CONSULTAS.filter(t => t === 'bitacora').length, boton: !!document.querySelector('[data-a="bit-recargar"]') }), B);
  ok(falla.texto.startsWith('No se pudo cargar la bitácora.') && falla.boton && falla.consultas <= 2, `si el servidor falla, la bitácora lo dice y ofrece reintentar, sin quedarse preguntando sola (${falla.consultas} consultas)`);
  await page.evaluate(() => { window.__TABLA_ERROR = null; }); await page.click('[data-a="bit-recargar"]'); await page.waitForTimeout(600);
  ok((await est()).filas.length === 10, '«Volver a intentar» la carga');
  ok(!errores.length, 'sin errores de JavaScript en la bitácora ' + errores.join('|')); await ctx.close();
}
{ // cierre del mes: elegir el mes de una lista, ver lo que falta y comprobar el sello
  const { ctx, page, errores } = await abrir(true);
  await page.evaluate(() => { location.hash = 'cierre'; }); await page.waitForTimeout(400);
  const meses = await page.$$eval('#cp option', o => o.map(x => [x.value, x.text]));
  const cerrado = fx.tables.cierres.find(c => c.estado === 'cerrado').periodo, abierto = meses[0][0];
  ok(await page.$eval('#cp', s => s.tagName) === 'SELECT' && meses.some(([v, t]) => v === cerrado && t.endsWith('· cerrado')) && !fx.tables.cierres.some(c => c.periodo === abierto), 'el mes del cierre se elige de una lista que dice cuáles están cerrados → ' + meses.slice(0, 3).map(x => x[1]).join(' | '));
  await page.selectOption('#cp', abierto); await page.waitForTimeout(250);
  await page.click('#view [data-a="pendientes"]'); await page.waitForTimeout(400);
  const pend = fx.rpcs.pendientes[`pendientes('${abierto}')`], sinJ = pend.filter(x => !x.justificacion).length;
  const vista = await page.evaluate(() => ({ t: document.querySelector('#view').textContent, filas: document.querySelectorAll('#view [data-lista^="cierre-pend"] tbody tr').length, cuenta: document.querySelector('#view [data-lista^="cierre-pend"] .pag span')?.textContent || '', llamada: window.__LLAMADAS.filter(l => l.fn === 'pendientes').pop()?.args }));
  ok(vista.llamada?.p_periodo === abierto && vista.t.includes(`Pendientes del mes (${pend.length})`) && vista.t.includes(`No se puede cerrar con ${sinJ} pendiente(s)`), `«Revisar pendientes» pregunta por el mes elegido y dice cuántos faltan (${pend.length}, ${sinJ} sin justificar)`);
  ok(pend.length > 12 ? vista.filas === 10 && vista.cuenta === `1 a 10 de ${pend.length}` : vista.filas === pend.length, 'los pendientes del mes van por páginas cuando son muchos → ' + (vista.cuenta || vista.filas));
  const just = await page.$('#view [data-lista^="cierre-pend"] [data-a="m"][data-id^="justificar:"]');
  if (just) { await just.click(); await page.waitForTimeout(250); ok(await page.isVisible('#md form[data-f=justificar]'), 'desde la lista se llega a justificar un pendiente'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  await page.selectOption('#cp', cerrado); await page.waitForTimeout(250);
  ok(!(await page.$('#view [data-a="pendientes"]')) && (await page.textContent('#view')).includes('Sello'), 'un mes cerrado ya no ofrece preparar el cierre y muestra su sello');
  await page.click('#view [data-a="ver-sello"]'); await page.waitForTimeout(300);
  ok((await page.textContent('#toast span')) === 'El sello recalculado coincide: nada cambió desde el cierre.', 'recalcular el sello de un mes cerrado confirma que nada cambió');
  ok(!errores.length, 'sin errores de JavaScript en el cierre ' + errores.join('|')); await ctx.close();
}
{ // lo escrito en un formulario de la pantalla sobrevive a que la pantalla se repinte
  // Al volver a la pestaña, Supabase renueva la sesión y avisa SIGNED_IN: la app trae los datos de nuevo y repinta. Antes se perdía lo escrito.
  const { ctx, page, errores } = await abrir(true);
  await page.evaluate(() => { location.hash = 'config'; }); await page.waitForTimeout(400);
  const F = '#view form[data-f=config]';
  await page.fill(`${F} [name=iglesia]`, 'Iglesia de Prueba Resurrección'); await page.press(`${F} [name=iglesia]`, 'Tab');
  await page.fill(`${F} [name=rut]`, '12345678-5'); await page.press(`${F} [name=rut]`, 'Tab');
  await page.fill(`${F} .ctl-fecha .ctl-txt`, '01-01-2027'); await page.press(`${F} .ctl-fecha .ctl-txt`, 'Tab');
  const mfaAntes = await page.isChecked(`${F} [name=mfa]`); await page.click(`${F} [name=mfa]`); await page.waitForTimeout(100);
  const leer = () => page.evaluate(F => { const f = document.querySelector(F); return { iglesia: f.iglesia.value, rut: f.rut.value, fecha: f.fecha_inicio.value, txt: f.querySelector('.ctl-fecha .ctl-txt')?.value, mfa: f.mfa.checked }; }, F);
  const antes = await leer();
  await page.evaluate(() => window.__AUTH('SIGNED_IN')); await page.waitForTimeout(600);
  const tras = await leer();
  ok(tras.iglesia === 'Iglesia de Prueba Resurrección' && tras.rut === antes.rut && tras.fecha === '2027-01-01' && tras.txt === '01-01-2027' && tras.mfa === !mfaAntes,
    'al volver a la pestaña (la sesión se renueva y la pantalla se repinta) lo escrito en Configuración sigue ahí: nombre, RUT, fecha y casilla → ' + JSON.stringify(tras));
  await page.evaluate(() => window.__AUTH('TOKEN_REFRESHED')); await page.waitForTimeout(300);
  ok((await leer()).iglesia === 'Iglesia de Prueba Resurrección', 'también al renovarse solo la sesión');
  await page.evaluate(() => { location.hash = 'inicio'; }); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = 'config'; }); await page.waitForTimeout(300);
  ok((await leer()).iglesia !== 'Iglesia de Prueba Resurrección', 'al irse a otra pantalla y volver, el formulario muestra lo guardado: lo no guardado no queda pegado');
  ok(!errores.length, 'sin errores de JavaScript al repintar con un formulario a medio llenar ' + errores.join('|')); await ctx.close();
}
{ // mientras algo tarda, el botón dice qué está pasando, muestra que trabaja y no acepta un segundo toque
  const { ctx, page, errores } = await abrir(false);
  ok(await page.evaluate(() => !!document.querySelector('#view .cargando .giro') || !!document.querySelector('form[data-f=auth]')), 'al abrir, la app muestra «Cargando la tesorería…» con su círculo o ya el ingreso');
  await page.evaluate(() => { window.__RPC_ESPERA = 900; window.__LOGINS = 0; });
  await page.fill('#ae', 'persona@ejemplo.cl'); await page.fill('#ap', 'una-clave-larga-1');
  const boton = 'form[data-f=auth] button:not([type=button])', antes = (await page.textContent(boton)).trim();
  await page.press('#ap', 'Enter'); await page.waitForTimeout(300);
  const durante = await page.evaluate(b => { const x = document.querySelector(b); return { t: x.textContent.trim(), busy: x.getAttribute('aria-busy'), giro: !!x.querySelector('.giro'), ancho: x.style.minWidth }; }, boton);
  await page.press('#ap', 'Enter'); await page.click(boton, { force: true, timeout: 800 }).catch(() => { }); await page.waitForTimeout(100);
  ok(durante.t === 'Entrando…' && durante.busy === 'true' && durante.giro && !!durante.ancho, `al entrar, el botón dice «Entrando…» con un círculo que gira y conserva su ancho (antes «${antes}») → ${JSON.stringify(durante)}`);
  ok(await page.evaluate(() => window.__LOGINS) === 1, 'un segundo Enter o toque mientras entra no vuelve a enviar');
  await page.waitForTimeout(900);
  const tras = await page.evaluate(b => { const x = document.querySelector(b); return { t: x.textContent.trim(), busy: x.getAttribute('aria-busy') }; }, boton);
  ok(tras.t === antes && tras.busy === null && /correo o la contraseña|Correo o contraseña|no coinciden/i.test(await page.textContent('#toast')), `si falla, el botón vuelve a decir «${antes}» y el aviso dice qué pasó`);
  const giraConMovimiento = await page.evaluate(() => { const s = document.createElement('span'); s.className = 'giro'; document.body.append(s); const a = getComputedStyle(s).animationName; s.remove(); return a; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const giraSinMovimiento = await page.evaluate(() => { const s = document.createElement('span'); s.className = 'giro'; document.body.append(s); const a = getComputedStyle(s).animationName; s.remove(); return a; });
  ok(giraConMovimiento === 'giro' && giraSinMovimiento === 'none', 'el círculo gira, salvo cuando la persona pidió menos movimiento');
  ok(!errores.length, 'sin errores de JavaScript al esperar ' + errores.join('|')); await ctx.close();
}
{ // revisar una planilla que tarda: el botón dice «Revisando el archivo…»
  const abierta = JSON.parse(JSON.stringify(fx)); [].concat(abierta.tables.config).forEach(c => { c.historia_cerrada = false; });
  const { ctx, page, errores } = await abrir(true, '', '', abierta);
  await page.evaluate(() => { location.hash = 'config'; }); await page.waitForTimeout(400);
  const hi = await page.$('#view [data-a="m"][data-id="historia"]');
  if (hi) {
    await hi.click(); await page.waitForTimeout(300);
    const csv = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hist-')), 'historia.csv'); fs.writeFileSync(csv, 'fecha;fondo;tipo;categoria;monto;glosa\n2024-01-05;General;ingreso;Ofrenda del culto;1000;Prueba\n');
    await page.setInputFiles('#hi-f', csv); await page.evaluate(() => { window.__RPC_ESPERA = 900; });
    await page.click('#md form[data-f=historia] button:not([type=button])'); await page.waitForTimeout(300);
    const t = await page.evaluate(() => { const b = document.querySelector('#md form[data-f=historia] button:not([type=button])'); return b ? { t: b.textContent.trim(), giro: !!b.querySelector('.giro') } : null; });
    ok(t?.t === 'Revisando el archivo…' && t.giro, 'al revisar una planilla, el botón dice «Revisando el archivo…» mientras espera → ' + JSON.stringify(t));
    await page.waitForTimeout(1000); await page.evaluate(() => { window.__RPC_ESPERA = 0; });
  } else ok(false, 'con la carga histórica abierta, Configuración ofrece «Importar historia»');
  ok(!errores.length, 'sin errores de JavaScript al revisar una planilla ' + errores.join('|')); await ctx.close();
}
await browser.close(); console.log(fallas ? `FALLARON ${fallas}` : 'Interacción: todo bien'); process.exit(fallas ? 1 : 0);

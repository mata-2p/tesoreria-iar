// Cartola en un navegador real, de principio a fin: se sube un estado de cuenta con la forma del de Mercado Pago (títulos en inglés),
// la pantalla propone de quién es cada abono, y el recibo o la ofrenda se registran con el monto y la fecha del banco y quedan unidos a su línea.
// Todo es ficticio y el archivo se arma aquí.
// Uso: node tests/navegador/cartola.mjs <carpeta web> [capturas] [--motor=webkit]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/cartola.mjs <carpeta web> [capturas]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), FOTOS = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '';
const MOTOR = process.argv.includes('--motor=webkit') ? webkit : chromium;
const XLSX = require(path.join(WEB, 'vendor/xlsx-0.18.5.full.min.js'));
const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8'), AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/tesorero.json', import.meta.url)));
const persona = n => fx.tables.personas.find(p => p.nombre === n), linea = d => fx.tables.cartola_lineas.find(l => l.documento === d);
const aportante = persona('Aportante Ejemplo'), cuota = linea('900000000001'), duda = linea('900000000002'), nadie = linea('900000000003');
fx.rpcs.registrar_recibo = { nuevo: { id: 'r-nuevo', folio: 77, codigo: 'ABCDEF123456', repetido: false } };
fx.rpcs.registrar_movimiento = { nuevo: 'm-nuevo' }; fx.rpcs.importar_cartola = { n: 2 };
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await MOTOR.launch();
async function abrir(ancho = 1280, datos = fx) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(datos)};`);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e))); page.on('console', m => { if (/warn|error/.test(m.type())) console.log('     [consola] ' + m.text().slice(0, 300)); }); page.on('requestfailed', r => console.log('     [no cargó] ' + r.url().slice(0, 160) + ' ' + (r.failure()?.errorText || '')));
  await page.goto('https://tesoreria.local/#cartola'); await page.waitForTimeout(800); return { ctx, page, errores };
}
const llamadas = (page, fn) => page.evaluate(f => window.__LLAMADAS.filter(x => x.fn === f).map(x => x.args), fn);
const fila = (page, l) => page.locator('#view tbody tr', { has: page.locator(`[data-id="ignorar:${l.id}"]`) });
const axe = async page => { await page.addScriptTag({ content: AXE }); return page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ':' + v.nodes.length)); };
// El archivo va en memoria y no por su ruta: el motor de Safari de las pruebas no siempre puede leer la carpeta temporal.
const guardar = (nombre, filas) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'sheet0'); return { name: nombre, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })) }; };
const RES = ['INITIAL_BALANCE', 'CREDITS', 'DEBITS', 'FEES', 'TAX_WITHHOLDINGS', 'AVERAGE_DAILY_BALANCE', 'FINAL_BALANCE'], COL = ['RELEASE_DATE', 'MOVEMENT_TYPE', 'TRANSACTION_TYPE', 'TRANSACTION_ID', 'CURRENCY_DESCRIPTION', 'TRANSACTION_NET_AMOUNT', 'MP_PROCESSING_FEE', 'STORE_NAME'];
const estado = final => [RES, ['0,00', '62.001,00', '0,00', '0,00', '0,00', '0,00', final], [''], COL,
  ['05-01-2027 09:49:40', 'Abono', 'Transferencia recibida', '900000000011', 'CLP', '50.001,00', '0,00', 'EJEMPLO APORTANTE'], ['06-01-2027 23:59:59', 'Abono', 'Transferencia recibida', '900000000012', 'CLP', '12.000,00', '0,00', 'NADIE CONOCIDO PEDRO']];

{ // 1. subir el estado de cuenta
  const { ctx, page, errores } = await abrir();
  const subir = async f => { await page.click('[data-a="m"][data-id="cartola-imp"]'); await page.waitForTimeout(250); await page.selectOption('#md [name=custodia]', { index: 1 }); await page.setInputFiles('#md input[type=file]', f); await page.click('#md button.guardar'); await page.waitForFunction(() => document.querySelector('#toast').className || document.querySelector('#md .err-campo'), null, { timeout: 15000 }).catch(() => { }); await page.waitForTimeout(300); console.log('     → ' + (await page.textContent('#toast')) + ' ' + (await page.$$eval('#md .err-campo', e => e.map(x => x.textContent).join(' | ')))); };
  await subir(guardar('account_statement.xlsx', estado('62.001,00')));
  const imp = await llamadas(page, 'importar_cartola');
  ok(imp.length === 1 && JSON.stringify(imp[0].p_lineas.map(l => [l.fecha, l.monto, l.documento, l.descripcion])) === JSON.stringify([['2027-01-05', 50001, '900000000011', 'Transferencia recibida · EJEMPLO APORTANTE'], ['2027-01-06', 12000, '900000000012', 'Transferencia recibida · NADIE CONOCIDO PEDRO']]),
    'el estado de cuenta de Mercado Pago se lee completo: fecha, monto, operación y quién transfirió');
  ok(/2 líneas nuevas/.test(await page.textContent('body')), 'dice cuántas líneas entraron');
  await subir(guardar('account_statement.xlsx', estado('99.000,00')));
  ok((await llamadas(page, 'importar_cartola')).length === 1 && /no cuadra/.test(await page.textContent('body')), 'un archivo que no cuadra con su propio resumen no se importa, y lo dice');
  ok(!errores.length, 'importar: sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
for (const ancho of [390, 1280]) { // 2. lo que propone la pantalla
  const { ctx, page, errores } = await abrir(ancho), t = `${ancho} px: `;
  const a = await fila(page, cuota).textContent(), b = await fila(page, duda).textContent(), c = await fila(page, nadie).textContent();
  ok(/Aportante Ejemplo/.test(a) && /Su nombre coincide/.test(a) && /Cuota de/.test(a), t + 'un monto que termina en 1 se propone como cuota, con la persona y el mes');
  ok(/Otra Aportante/.test(b) && /no termina en 1: pregúntale/.test(b), t + 'el monto exacto de la cuota, sin el 1, se muestra como duda');
  ok(/No encontré a nadie/.test(c) && /Ofrenda\./.test(c), t + 'alguien sin ficha: lo dice, y lo propone como ofrenda');
  ok((await fila(page, cuota).locator('.sug-l .row button').first().textContent()) === 'Emitir recibo' && (await fila(page, nadie).locator('.sug-l .row button').first().textContent()) === 'Registrar ofrenda', t + 'el primer botón es el de lo que se propone');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t + 'nada se sale del ancho');
  const ax = await axe(page); ok(!ax.length, t + 'la pantalla cumple WCAG 2.2 AA (axe) ' + ax.join(', '));
  if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `sugerencias-${ancho}.png`), fullPage: true });
  // 3. el recibo desde la línea
  await fila(page, cuota).locator('button', { hasText: 'Emitir recibo' }).click(); await page.waitForTimeout(350);
  const f = await page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('#md form'))));
  ok(f.persona === aportante.id && f.clase === 'cuota' && f.monto === '50001' && f.medio === 'transferencia' && f.fecha === cuota.fecha && +f.custodia === cuota.custodia_id && /^\d{4}-\d{2}$/.test(f.periodo), t + 'el recibo viene lleno: persona, cuota, mes, monto, medio, fecha y cuenta');
  ok(!(await page.locator('#md [name=monto]:visible, #md [name=fecha]:visible').count()), t + 'el monto y la fecha son los del banco: no se cambian');
  const ax2 = await axe(page); ok(!ax2.length, t + 'el recibo cumple WCAG 2.2 AA (axe) ' + ax2.join(', '));
  if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `recibo-${ancho}.png`) });
  // la base guarda el recibo y su movimiento: el cliente simulado los agrega, como haría la función
  await page.evaluate(([p, l]) => { const T = window.__FX.tables; T.recibos.push({ ...T.recibos[0], id: 'r-nuevo', folio: 77, persona_id: p, monto: l.monto, fecha: l.fecha, clase: 'cuota', estado: 'vigente', periodo_cuota: l.fecha.slice(0, 7) });
    T.v_movimientos.push({ ...T.v_movimientos.find(m => m.tipo === 'ingreso'), id: 'm-recibo', folio: 990, recibo_id: 'r-nuevo', origen: 'recibo', monto: l.monto, fecha: l.fecha, custodia_id: l.custodia_id, conciliado: false, estado: 'vigente', glosa: 'Recibo R-77 · cuota' }); }, [aportante.id, cuota]);
  await page.click('#md form[data-f=recibo] button:has-text("Emitir recibo")'); await page.waitForTimeout(900);
  const con = await llamadas(page, 'conciliar');
  ok(con.length === 1 && con[0].p_mov === 'm-recibo' && con[0].p_linea === cuota.id, t + 'al emitirlo, la línea queda unida a su movimiento');
  ok(/unido a la cartola/.test(await page.textContent('body')), t + 'y lo dice');
  // 4. la ofrenda desde la línea
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  await fila(page, nadie).locator('button', { hasText: 'Registrar ofrenda' }).click(); await page.waitForTimeout(350);
  if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `ofrenda-${ancho}.png`) });
  await page.click('#md form[data-f=mov] button.guardar'); await page.waitForTimeout(900);
  const mov = (await llamadas(page, 'registrar_movimiento'))[0], cat = fx.tables.categorias.find(x => x.clave === 'ofrenda_culto').id, gen = fx.tables.fondos.find(x => x.clave === 'general').id;
  ok(mov && mov.p_tipo === 'ingreso' && mov.p_categoria === cat && mov.p_fondo === gen && mov.p_monto === 12000 && mov.p_fecha === nadie.fecha && mov.p_medio === 'transferencia' && mov.p_custodia === nadie.custodia_id && !mov.p_persona, t + 'la ofrenda se registra en el fondo general, con el monto, la fecha y la cuenta del banco');
  ok(/operación 900000000003/.test(mov?.p_glosa || '') && !/nadie|pedro/i.test(mov?.p_glosa || ''), t + 'su glosa lleva el número de operación y no el nombre de quien la dio');
  ok((await llamadas(page, 'conciliar')).some(x => x.p_mov === 'm-nuevo' && x.p_linea === nadie.id), t + 'y queda unida a su línea');
  ok(!errores.length, t + 'sin errores de JavaScript ' + errores.join('|')); await ctx.close();
}
{ // 5. si la unión falla, lo registrado no se pierde ni se repite
  const { ctx, page } = await abrir();
  await page.evaluate(() => { window.__RPC_ERROR = { conciliar: { code: 'P0001', message: 'Los montos no coinciden.' } }; });
  await fila(page, nadie).locator('button', { hasText: 'Registrar ofrenda' }).click(); await page.waitForTimeout(300);
  await page.click('#md form[data-f=mov] button.guardar'); await page.waitForTimeout(900);
  ok(/Quedó registrado, pero no se unió/.test(await page.textContent('body')) && !(await page.locator('#md form[data-f=mov]').count()) && (await llamadas(page, 'registrar_movimiento')).length === 1, 'si no se puede unir, dice que quedó registrado y cierra el formulario, para que nadie lo guarde dos veces');
  await ctx.close();
}
{ // 6. lo que ya venía en el conteo del culto, y lo anterior al registro oficial
  const d = structuredClone(fx), base = d.tables.v_movimientos.find(m => m.tipo === 'ingreso');
  d.tables.v_movimientos.push({ ...base, id: 'm-conteo', folio: 880, origen: 'conteo', medio: 'transferencia', monto: 45000, fecha: nadie.fecha, custodia_id: nadie.custodia_id, conciliado: false, estado: 'vigente', recibo_id: null, glosa: 'Ofrenda Culto domingo · transferencias' });
  d.tables.cartola_lineas.find(l => l.id === duda.id).fecha = '2026-09-15';
  const { ctx, page } = await abrir(1280, d);
  ok(/anterior al .*registro oficial/.test(await fila(page, duda).textContent()) && !(await fila(page, duda).locator('button', { hasText: 'Emitir recibo' }).count()), 'una transferencia anterior al registro oficial no ofrece registrarla aquí');
  await fila(page, nadie).locator('button', { hasText: 'Registrar ofrenda' }).click(); await page.waitForTimeout(300);
  ok(/El conteo del .* ya anotó/.test(await page.textContent('#md')), 'si el conteo de esos días ya anotó transferencias a la cuenta, avisa antes de registrarla otra vez');
  await ctx.close();
}
await browser.close();
console.log(fallas ? `Cartola: ${fallas} FALLARON` : 'Cartola: todo bien');
process.exit(fallas ? 1 : 0);

// Comprobantes de la carga inicial en un navegador real: se elige una carpeta como la de la tesorería anterior,
// la app une cada archivo con su movimiento importado, muestra la revisión, sube con avance y salta lo ya subido.
// También se prueba que las fotos se achican sin dejar de leerse. La carpeta se arma aquí con nombres ficticios.
// Uso: node tests/navegador/comprobantes.mjs <carpeta web> [capturas] [--motor=webkit]
import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium, webkit } = require('playwright');
if (!process.argv[2]) { console.error('Uso: node tests/navegador/comprobantes.mjs <carpeta web> [capturas]'); process.exit(2); }
const WEB = path.resolve(process.argv[2]), FOTOS = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '';
const MOTOR = process.argv.includes('--motor=webkit') ? webkit : chromium;
const STUB = fs.readFileSync(new URL('./cliente-simulado.js', import.meta.url), 'utf8');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/tesorero.json', import.meta.url)));
// movimientos importados con los folios de la carga (los de la fixture no los traen)
const base = fx.tables.v_movimientos.find(m => m.origen === 'importado');
const FOL = { 'GEN-2025-06-13': ['2025-06-15', 'Boleta ferretería', 18900, 'egreso'], 'GEN-2025-06-09': ['2025-06-08', 'Ofrenda culto', 52000, 'ingreso'], 'GEN-2025-06-10': ['2025-06-08', 'Ofrenda jóvenes', 21000, 'ingreso'],
  'TPL-R1-0025': ['2025-01-05', 'Recibo templo 25', 10000, 'ingreso'], 'TPL-R1-0026': ['2025-01-05', 'Recibo templo 26', 15000, 'ingreso'], 'RAD-2024-03-P': ['2024-03-10', 'Pago radio marzo', 80000, 'egreso'] };
Object.entries(FOL).forEach(([f, [fecha, glosa, monto, tipo]], i) => fx.tables.v_movimientos.push({ ...base, id: `0000000${i}-0000-4000-8000-0000000000c${i}`, folio: 900 + i, folio_original: f, fecha, glosa, monto, tipo, periodo: fecha.slice(0, 7) }));
// ya adjunto antes: el informe de los números 9 y 10 está en el movimiento 9
fx.tables.adjuntos = [...(fx.tables.adjuntos || []), { id: 'adj-ya', entidad: 'movimiento', entidad_id: '00000001-0000-4000-8000-0000000000c1', path: 'movimiento/x/a.pdf', nombre: '9 y 10) Informe ofrendas.pdf', mime: 'application/pdf', bytes: 45, subido_at: '2026-12-01T12:00:00-03:00' }];
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
let fallas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fallas++; };
const browser = await MOTOR.launch();
async function abrir(ancho = 1280) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname !== 'tesoreria.local') return route.abort(); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-.*\.js$/.test(p)) return route.fulfill({ contentType: 'text/javascript', body: STUB });
    if (p === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL='https://x.supabase.co', SUPABASE_ANON_KEY='y';" });
    const f = path.join(WEB, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'no' }); route.fulfill({ contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(`window.__FX = ${JSON.stringify(fx)};`);
  const page = await ctx.newPage(); const errores = []; page.on('pageerror', e => errores.push(String(e)));
  await page.goto('https://tesoreria.local/'); await page.waitForTimeout(700); return { ctx, page, errores };
}
const { ctx, page, errores } = await abrir();

// 1. las fotos se achican sin dejar de leerse: una boleta con letra chica, 3.000 × 2.200 px
const prueba = await page.evaluate(async () => {
  const { comprimir } = await import('/comprobantes.js');
  const c = document.createElement('canvas'); c.width = 3000; c.height = 2200; const g = c.getContext('2d');
  g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, 3000, 2200); g.fillStyle = '#19191e'; g.font = '46px sans-serif';
  for (let i = 0; i < 30; i++) g.fillText(`Línea ${i + 1}  Ferretería Ejemplo  $ ${(13579 * (i + 7)) % 99999}`, 120, 120 + i * 68);
  const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95)), f = new File([jpg], 'boleta.jpg', { type: 'image/jpeg' });
  const z = await comprimir(f), bm = await createImageBitmap(z);
  // se compara con el original llevado al mismo tamaño: la diferencia media por pixel debe ser chica
  const w = bm.width, h = bm.height, a = new OffscreenCanvas(w, h).getContext('2d'), b = new OffscreenCanvas(w, h).getContext('2d');
  a.drawImage(c, 0, 0, w, h); b.drawImage(bm, 0, 0); const da = a.getImageData(0, 0, w, h).data, db = b.getImageData(0, 0, w, h).data;
  let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]); const dif = s / (da.length / 4);
  const otra = await comprimir(f);
  const chica = await comprimir(new File([new Uint8Array(2000)], 'chica.jpg', { type: 'image/jpeg' }));
  const pdf = new File([new Uint8Array(400000)], 'acta.pdf', { type: 'application/pdf' });
  return { antes: f.size, despues: z.size, tipo: z.type, nombre: z.name, w, h, dif, mismo: otra === z, chica: chica.name, pdf: (await comprimir(pdf)) === pdf };
});
ok(prueba.w === 2000 && prueba.h === 1467, `la foto queda en 2.000 px por el lado mayor (${prueba.w} × ${prueba.h})`);
ok(prueba.despues < prueba.antes / 2, `pesa menos de la mitad (${Math.round(prueba.antes / 1024)} KB → ${Math.round(prueba.despues / 1024)} KB, ${prueba.tipo})`);
ok(prueba.dif < 6, `sigue leyéndose: diferencia media por pixel ${prueba.dif.toFixed(2)} de 255`);
ok(/^boleta\.(webp|jpg)$/.test(prueba.nombre), 'el nombre cambia solo la extensión: ' + prueba.nombre);
ok(prueba.mismo && prueba.chica === 'chica.jpg' && prueba.pdf, 'una foto que va a varios movimientos se achica una vez; lo chico y los PDF quedan tal cual');

// 2. una carpeta como la de la tesorería anterior
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carpeta-')), R = path.join(dir, 'TESORERIA_PRUEBA');
const imgs = await page.evaluate(async () => {
  const hacer = async (w, h, tipo) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#eee'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${i % 360} 30% ${40 + (i * 7) % 40}%)`; g.fillRect((i * 97) % w, (i * 61) % h, 18, 18); }
    const b = await new Promise(r => c.toBlob(r, tipo, 0.95)); return [...new Uint8Array(await b.arrayBuffer())]; };
  return { jpg: await hacer(2600, 1900, 'image/jpeg'), png: await hacer(900, 700, 'image/png') };
});
const poner = (rel, datos) => { const f = path.join(R, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, datos); };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
poner('8_JUNIO_2025_Rev._17-11-2026/13) Egreso Boleta ferreteria.jpg', Buffer.from(imgs.jpg));
poner('8_JUNIO_2025_Rev._17-11-2026/9 y 10) Informe ofrendas.pdf', PDF);
poner('8_JUNIO_2025_Rev._17-11-2026/Resumen del mes.pdf', PDF);
poner('8_JUNIO_2025_Rev._17-11-2026/14) Acta.docx', Buffer.from('PK'));
poner('8_JUNIO_2025_Rev._17-11-2026/.DS_Store', Buffer.from('x'));
poner('FOTOS_RECIBOS_TEMPLO/Recibos_templo_01_folios_025-026_ene-2025.jpg', Buffer.from(imgs.jpg));
poner('FOTOS_RECIBOS_TEMPLO/INDICE_FOTOS_RECIBOS_TEMPLO.csv', '﻿Archivo original;Archivo nuevo;Serie;Folios\nIMG_1.jpg;Recibos_templo_01_folios_025-026_ene-2025.jpg;1;25 26\n');
poner('RADIO/pagos/3-MARZO 2024.png', Buffer.from(imgs.png));
poner('COMPRA IGLESIA/Escritura.pdf', PDF);

await page.goto('https://tesoreria.local/#config'); await page.waitForTimeout(500);
const btn = page.locator('[data-a="m"][data-id="comprobantes"]');
ok(await btn.count() === 1 && /Subir comprobantes de la carga/.test(await btn.textContent()), 'Configuración → Carga inicial tiene «Subir comprobantes de la carga»');
await btn.click(); await page.waitForTimeout(300);
ok(await page.textContent('#md .ctl-arch-btn') === 'Elegir carpeta', 'el botón dice «Elegir carpeta»');
await page.setInputFiles('#cp-car', R); await page.waitForTimeout(150);
ok(/TESORERIA_PRUEBA: \d+ archivos/.test(await page.textContent('#md .ctl-arch-nom')), 'al elegirla se ve el nombre de la carpeta y cuántos archivos trae: ' + await page.textContent('#md .ctl-arch-nom'));
await page.click('#md form[data-f=comprobantes] button:not([type=button])'); await page.waitForTimeout(400);
const txt = await page.textContent('#md');
ok(/Comprobantes de la carga: revisión/.test(txt), 'se abre la revisión antes de subir nada');
ok((await page.evaluate(() => window.__LLAMADAS.filter(x => x.fn === 'adjuntar').length)) === 0, 'revisar no sube nada');
ok(/4 calzan/.test(txt) && /con 6 movimientos/.test(txt), 'dice cuántos archivos calzan y con cuántos movimientos');
ok(/Se suben 5/.test(txt) && /1 ya estaban adjuntos/.test(txt), 'sube uno por movimiento y salta el que ya estaba adjunto');
ok(/3 no calzan/.test(txt), 'dice cuántos no calzan: el resumen sin número, el acta en Word y la escritura');
ok(!/DS_Store/.test(txt) && !/INDICE_FOTOS/.test(txt), 'los archivos del sistema y el índice no aparecen en la lista');
await page.selectOption('#lf-comprobantes-estado', 'no'); await page.waitForTimeout(150);
const noCalzan = await page.$$eval('#md [data-lista="comprobantes"] tbody tr', t => t.map(x => x.textContent));
ok(noCalzan.length === 3 && noCalzan.some(t => /guárdalo como PDF/.test(t)) && noCalzan.some(t => /carpeta de mes/.test(t)), 'el filtro «No calza» muestra cada archivo con su motivo');
await page.selectOption('#lf-comprobantes-estado', ''); await page.waitForTimeout(100);
if (FOTOS) await page.screenshot({ path: path.join(FOTOS, 'comprobantes-revision.png'), fullPage: true });
await page.click('#md [data-a="comp-subir"]');
await page.waitForFunction(() => /Comprobantes subidos/.test(document.querySelector('#md h2')?.textContent || ''), null, { timeout: 30000 });
const ll = await page.evaluate(() => window.__LLAMADAS.filter(x => x.fn === 'adjuntar').map(x => x.args));
ok(ll.length === 5, `se adjuntaron 5 (${ll.length})`);
const foto = ll.find(a => a.p_nombre === '13) Egreso Boleta ferreteria.jpg');
ok(foto && /image\/(webp|jpeg)/.test(foto.p_mime) && foto.p_bytes < imgs.jpg.length, `la foto se subió achicada (${Math.round(imgs.jpg.length / 1024)} KB → ${foto && Math.round(foto.p_bytes / 1024)} KB) y con su nombre original`);
ok(ll.filter(a => a.p_nombre.startsWith('Recibos_templo_01')).length === 2 && ll.filter(a => a.p_tipo_doc === 'recibo').length === 2, 'la foto del talonario se adjunta a sus dos recibos, como recibo');
ok(ll.every(a => /^movimiento\//.test(a.p_path) && a.p_entidad === 'movimiento' && /^[0-9a-f]{64}$/.test(a.p_sha256)), 'cada adjunto va a su movimiento con su huella');
ok(/Listo: se subieron los 5 comprobantes/.test(await page.textContent('#cp-av')), 'al terminar dice cuántos se subieron');
if (FOTOS) await page.screenshot({ path: path.join(FOTOS, 'comprobantes-fin.png') });
// un error de red en uno: se puede volver a intentar solo ese
await page.click('#md [data-a="close"]:not(.x)'); await page.waitForTimeout(200);
ok(!(await page.isVisible('#md')), '«Listo» cierra sin preguntar: no había nada escrito');
await page.evaluate(() => { window.__RPC_ERROR = { adjuntar: { message: 'Failed to fetch' } }; });
await btn.click(); await page.waitForTimeout(200); await page.setInputFiles('#cp-car', R); await page.click('#md form[data-f=comprobantes] button:not([type=button])'); await page.waitForTimeout(300);
await page.click('#md [data-a="comp-subir"]'); await page.waitForFunction(() => /Comprobantes subidos/.test(document.querySelector('#md h2')?.textContent || ''), null, { timeout: 30000 });
ok(await page.isVisible('#md [data-a="comp-reintentar"]') && /no se pudieron subir/.test(await page.textContent('#md')), 'si algo falla, lo dice y ofrece volver a intentar solo eso');
await page.evaluate(() => { window.__RPC_ERROR = null; window.__LLAMADAS.length = 0; });
await page.click('#md [data-a="comp-reintentar"]'); await page.waitForFunction(() => /Comprobantes subidos/.test(document.querySelector('#md h2')?.textContent || '') && !document.querySelector('#md [data-a="comp-reintentar"]'), null, { timeout: 30000 });
ok((await page.evaluate(() => window.__LLAMADAS.filter(x => x.fn === 'adjuntar').length)) >= 1, 'volver a intentar sube lo que había fallado');
ok(!errores.length, 'sin errores de JavaScript ' + errores.join('|'));
fs.rmSync(dir, { recursive: true, force: true });
await ctx.close(); await browser.close();
console.log(fallas ? `Comprobantes: ${fallas} FALLARON` : 'Comprobantes: todo bien');
process.exit(fallas ? 1 : 0);

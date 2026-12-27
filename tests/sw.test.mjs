// La copia de la app para usar sin señal (web/sw.js). Se prueba sin navegador: el archivo se ejecuta con una caché y una red de mentira.
// Qué debe cumplir: guarda todo lo que la app necesita para abrir sin señal, con señal siempre entrega la versión publicada,
// sin señal entrega la copia, borra la copia anterior al actualizarse y nunca guarda lo que va a la base de datos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const RAIZ = new URL('..', import.meta.url).pathname, WEB = RAIZ + 'web/';
const src = fs.readFileSync(WEB + 'sw.js', 'utf8');
const ORIGEN = 'https://tesoreria.test';

function montar(red) {
  const copias = new Map();                                    // nombre de la caché -> (dirección -> respuesta)
  const abs = u => new URL(u, ORIGEN + '/').href;
  const caches = {
    open: async n => { if (!copias.has(n)) copias.set(n, new Map()); const m = copias.get(n); return { addAll: async l => { for (const u of l) m.set(abs(u), { ok: true, de: 'precarga:' + u }); }, put: async (req, r) => { m.set(req.url, r); } }; },
    keys: async () => [...copias.keys()], delete: async n => copias.delete(n),
    match: async (req, opt) => { const u = abs(typeof req === 'string' ? req : req.url), sin = x => x.split('?')[0];
      for (const m of copias.values()) for (const [k, v] of m) if (k === u || (opt?.ignoreSearch && sin(k) === sin(u))) return v; }
  };
  const oyentes = {}, self = { addEventListener: (t, f) => { oyentes[t] = f; }, skipWaiting() { self.salto = true; }, clients: { claim: async () => { self.reclamo = true; } } };
  const ctx = { self, caches, fetch: red, URL, Response: { error: () => ({ error: true }) }, location: { origin: ORIGEN } };
  vm.runInNewContext(src + '\n;self.__c = { CACHE, ARCHIVOS };', ctx);
  const evento = async (tipo, e = {}) => { let p; oyentes[tipo]({ ...e, waitUntil: x => { p = x; }, respondWith: x => { p = x; } }); return { atendido: p !== undefined, valor: await p }; };
  const pedir = (ruta, extra = {}) => evento('fetch', { request: { url: ruta.startsWith('http') ? ruta : ORIGEN + ruta, method: 'GET', mode: 'cors', ...extra } });
  return { copias, self, evento, pedir, ...self.__c, abs };
}
const respuesta = (ok, de) => ({ ok, de, clone() { return { ok, de: de + ' (copia)' }; } });
const enLinea = async req => respuesta(true, 'red:' + req.url), sinSenal = async () => { throw new TypeError('Failed to fetch'); };
const esperar = () => new Promise(r => setTimeout(r, 0));

test('la lista de archivos guardados existe completa en web/', () => {
  const { ARCHIVOS } = montar(enLinea);
  for (const a of ARCHIVOS) if (a !== './' && a !== 'config.js') assert.ok(fs.existsSync(WEB + a), `sw.js guarda ${a}, que no existe`);   // config.js se genera al publicar
  assert.equal(new Set(ARCHIVOS).size, ARCHIVOS.length, 'hay un archivo repetido');
});

test('todo lo que la app carga al abrir está en la lista: sin eso no abre sin señal', () => {
  const { ARCHIVOS } = montar(enLinea), falta = [];
  const pedir = a => { const u = a.replace(/^\.\//, ''); if (!/^(https?:|data:|#|mailto:)/.test(u) && !ARCHIVOS.includes(u)) falta.push(u); };
  const html = fs.readFileSync(WEB + 'index.html', 'utf8');
  for (const m of html.matchAll(/<(?:script|img)[^>]*\ssrc="([^"]+)"|<link[^>]*\shref="([^"]+)"/g)) pedir(m[1] || m[2]);
  for (const f of ['app.js', 'validar.js', 'guia.js', 'recorrido.js', 'iconos.js', 'listas.js', 'controles.js', 'comprobantes.js', 'cartola.js']) for (const m of fs.readFileSync(WEB + f, 'utf8').matchAll(/^import [^;]*? from '\.\/([^']+)';/gms)) pedir(m[1]);
  for (const m of fs.readFileSync(WEB + 'styles.css', 'utf8').matchAll(/url\(["']?([^"')]+)["']?\)/g)) pedir(m[1]);
  for (const m of fs.readFileSync(WEB + 'app.js', 'utf8').matchAll(/["'`](vendor\/[\w.\/-]+\.js|marca\/[\w.\/-]+\.(?:png|svg|webp))["'`]/g)) pedir(m[1]);
  assert.deepEqual([...new Set(falta)], [], 'faltan en ARCHIVOS de sw.js');
});

test('al instalarse guarda todos los archivos y toma el control sin esperar', async () => {
  const s = montar(enLinea); await s.evento('install');
  assert.ok(s.self.salto, 'no llama a skipWaiting');
  assert.deepEqual([...s.copias.keys()], [s.CACHE]);
  assert.equal(s.copias.get(s.CACHE).size, s.ARCHIVOS.length);
});

test('al activarse borra la copia de la versión anterior y conserva la actual', async () => {
  const s = montar(enLinea);
  s.copias.set('tesoreria-v1', new Map([[s.abs('app.js'), respuesta(true, 'vieja')]])); s.copias.set('otra-cosa', new Map());
  await s.evento('install'); await s.evento('activate');
  assert.deepEqual([...s.copias.keys()], [s.CACHE]);
  assert.ok(s.self.reclamo, 'no toma las pestañas abiertas');
});

test('con señal entrega la versión publicada y actualiza la copia', async () => {
  const s = montar(enLinea); await s.evento('install');
  const r = await s.pedir('/app.js'); await esperar();
  assert.ok(r.atendido); assert.equal(r.valor.de, 'red:' + ORIGEN + '/app.js');
  assert.equal(s.copias.get(s.CACHE).get(ORIGEN + '/app.js').de, 'red:' + ORIGEN + '/app.js (copia)');
});

test('una respuesta con error del servidor se entrega, pero no reemplaza la copia buena', async () => {
  const s = montar(async req => respuesta(false, 'error 500')); await s.evento('install');
  const r = await s.pedir('/app.js'); await esperar();
  assert.equal(r.valor.de, 'error 500');
  assert.equal(s.copias.get(s.CACHE).get(ORIGEN + '/app.js').de, 'precarga:app.js');
});

test('sin señal entrega la copia guardada, también si la dirección trae parámetros', async () => {
  const s = montar(sinSenal); await s.evento('install');
  assert.equal((await s.pedir('/styles.css')).valor.de, 'precarga:styles.css');
  assert.equal((await s.pedir('/app.js?v=3')).valor.de, 'precarga:app.js');
});

test('sin señal, abrir cualquier dirección de la app muestra la app; un archivo desconocido falla sin inventar nada', async () => {
  const s = montar(sinSenal); await s.evento('install');
  assert.equal((await s.pedir('/pantalla-que-no-existe', { mode: 'navigate' })).valor.de, 'precarga:index.html');
  assert.deepEqual((await s.pedir('/no-existe.png')).valor, { error: true });
});

test('lo que va a la base de datos nunca pasa por la copia ni se guarda', async () => {
  let llamadas = 0; const s = montar(async req => { llamadas++; return respuesta(true, 'red'); }); await s.evento('install');
  const api = await s.pedir('https://proyecto.supabase.co/rest/v1/movimientos?select=*');
  const post = await s.pedir('/rest/v1/rpc/registrar_movimiento', { method: 'POST' });
  await esperar();
  assert.equal(api.atendido, false, 'atendió una llamada a otro sitio'); assert.equal(post.atendido, false, 'atendió un envío de datos');
  assert.equal(llamadas, 0);
  assert.ok([...s.copias.get(s.CACHE).keys()].every(k => k.startsWith(ORIGEN + '/')), 'guardó algo de otro sitio');
});

test('el navegador siempre pregunta por la versión nueva de los archivos de la app', () => {
  const cab = fs.readFileSync(WEB + '_headers', 'utf8');
  for (const f of ['/', '/index.html', '/config.js', '/app.js', '/validar.js', '/guia.js', '/recorrido.js', '/iconos.js', '/listas.js', '/controles.js', '/comprobantes.js', '/cartola.js', '/styles.css', '/sw.js', '/manifest.webmanifest'])
    assert.match(cab, new RegExp(`^${f.replace(/[.\/]/g, '\\$&')}\\n(?:  .*\\n)*?  Cache-Control: no-cache$`, 'm'), `falta «Cache-Control: no-cache» para ${f} en web/_headers`);
});

test('al publicar, la versión de la copia sale del contenido: cambia sola cuando cambia un archivo', { skip: process.platform === 'win32' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tes-sw-'));
  try {
    fs.cpSync(RAIZ + 'web', tmp + '/web', { recursive: true }); fs.cpSync(RAIZ + 'scripts', tmp + '/scripts', { recursive: true });
    const publicar = () => { execFileSync('sh', ['scripts/build-config.sh'], { cwd: tmp, env: { ...process.env, SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', SUPABASE_ANON_KEY: 'clave-de-prueba' }, stdio: 'pipe' });
      return fs.readFileSync(tmp + '/web/sw.js', 'utf8').match(/^const CACHE = '([^']+)';/m)[1]; };
    const a = publicar(), b = publicar();
    assert.match(a, /^tesoreria-[0-9a-f]{12}$/); assert.equal(a, b, 'publicar dos veces lo mismo debe dar la misma versión');
    fs.appendFileSync(tmp + '/web/app.js', '\n// cambio');
    assert.notEqual(publicar(), a, 'cambió un archivo y la versión de la copia quedó igual');
    vm.runInNewContext(fs.readFileSync(tmp + '/web/sw.js', 'utf8'), { self: { addEventListener() { } } });   // sigue siendo un archivo válido
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('al publicar, la dirección principal entra en config.js solo si es una dirección https limpia', { skip: process.platform === 'win32' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tes-dir-'));
  try {
    fs.cpSync(RAIZ + 'web', tmp + '/web', { recursive: true }); fs.cpSync(RAIZ + 'scripts', tmp + '/scripts', { recursive: true });
    const publicar = d => execFileSync('sh', ['scripts/build-config.sh'], { cwd: tmp, env: { ...process.env, SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', SUPABASE_ANON_KEY: 'clave-de-prueba', DIRECCION_PRINCIPAL: d }, stdio: 'pipe' });
    publicar('https://tesoreria.iglesia.cl/');
    assert.match(fs.readFileSync(tmp + '/web/config.js', 'utf8'), /^export const DIRECCION_PRINCIPAL = 'https:\/\/tesoreria\.iglesia\.cl\/';$/m);
    for (const malo of ['http://tesoreria.iglesia.cl/', "https://x.cl/';alert(1);//", 'https://x.cl/?a=1', 'https://u@x.cl/'])
      assert.throws(() => publicar(malo), undefined, `aceptó ${malo}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('este repositorio es público: ningún flujo usa secretos ni deja respaldos a la vista', () => {
  const dir = RAIZ + '.github/workflows/';
  for (const f of fs.readdirSync(dir)) {
    const y = fs.readFileSync(dir + f, 'utf8');
    assert.doesNotMatch(y, /secrets\./, `${f} usa un secreto: lo que sale de un flujo aquí lo puede descargar cualquiera. Va en el repositorio privado.`);
    assert.doesNotMatch(y, /pull_request_target/, `${f} usa pull_request_target`);
  }
  assert.ok(!fs.existsSync(dir + 'respaldo.yml'), 'el respaldo vive en el repositorio privado; aquí queda solo la plantilla');
  assert.match(fs.readFileSync(RAIZ + 'docs/plantillas/respaldo.yml', 'utf8'), /persist-credentials: false/);
});

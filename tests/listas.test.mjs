// Listas largas: qué filas pasan lo buscado y los filtros, y cuáles van en cada página (web/listas.js).
// Correr: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { plano, coincide, porPagina, cabenEnUna, pagina, paginaDe, filtrar, mesesDe, mesesEntre, medianocheChile, rangoMes, direccionPrincipal, destinoTraslado } from '../web/listas.js';

const WEB = new URL('../web/', import.meta.url).pathname;

test('buscar no depende de tildes, mayúsculas ni del orden de las palabras', () => {
  assert.equal(plano('Ángela ÑANCO'), 'angela nanco');
  assert.ok(coincide('Juan Antonio Pérez Soto', 'perez juan'));
  assert.ok(coincide('Cuota hipotecaria del templo', 'HIPOTEC'));
  assert.ok(!coincide('Juan Antonio Pérez', 'perez maria'), 'deben estar todas las palabras');
  assert.ok(coincide('lo que sea', '   '), 'sin nada escrito pasa todo');
  assert.ok(coincide(null, ''), 'un dato vacío no rompe la búsqueda');
});

test('en el teléfono van 10 filas por página y en una pantalla ancha 25', () => {
  assert.equal(porPagina(390), 10);
  assert.equal(porPagina(600), 10);
  assert.equal(porPagina(601), 25);
  assert.equal(porPagina(1280), 25);
});

test('una lista se parte en páginas solo cuando vale la pena', () => {
  assert.deepEqual(pagina(0, 25, 0), { p: 0, pags: 1, desde: 0, hasta: 0 });
  assert.deepEqual(pagina(26, 25, 0), { p: 0, pags: 1, desde: 0, hasta: 26 }, '26 filas no dejan una página con una sola');
  assert.equal(cabenEnUna(25), 30);
  assert.deepEqual(pagina(30, 25, 3), { p: 0, pags: 1, desde: 0, hasta: 30 });
  assert.deepEqual(pagina(31, 25, 0), { p: 0, pags: 2, desde: 0, hasta: 25 });
  assert.deepEqual(pagina(31, 25, 1), { p: 1, pags: 2, desde: 25, hasta: 31 });
  assert.deepEqual(pagina(1000, 10, 99), { p: 99, pags: 100, desde: 990, hasta: 1000 });
});

test('una página que ya no existe vuelve a la más cercana, nunca queda en blanco', () => {
  assert.equal(pagina(1000, 10, 500).p, 99, 'pasada del final: la última');
  assert.equal(pagina(1000, 10, -3).p, 0, 'antes del inicio: la primera');
  assert.equal(pagina(1000, 10, 'x').p, 0);
  assert.equal(pagina(1000, 10, undefined).p, 0);
  assert.equal(pagina(1000, 10, 2.9).p, 2);
  assert.equal(pagina(45, 10, 7).p, 4, 'al filtrar quedan menos páginas');
});

test('la lista que se pide al servidor va siempre de a páginas iguales', () => {
  assert.deepEqual(pagina(26, 25, 1, true), { p: 1, pags: 2, desde: 25, hasta: 26 });
  assert.deepEqual(pagina(0, 25, 0, true), { p: 0, pags: 1, desde: 0, hasta: 0 });
  assert.deepEqual(pagina(180, 10, 17, true), { p: 17, pags: 18, desde: 170, hasta: 180 });
});

test('una lista puede abrir en la página de la fila que importa', () => {
  assert.equal(paginaDe(0, 240, 10), 0);
  assert.equal(paginaDe(37, 240, 10), 3, 'la cuota 38 está en la cuarta página');
  assert.equal(paginaDe(239, 240, 10), 23, 'la última fila, en la última página');
  assert.equal(paginaDe(-1, 240, 10), 0, 'si no hay tal fila, la primera');
  assert.equal(paginaDe(11, 12, 10), 0, 'cuando todo cabe en una página, es esa');
  assert.equal(paginaDe(999, 240, 10), 23, 'nunca más allá de la última');
});

test('filtros y búsqueda se suman: la fila debe pasar todos', () => {
  const filas = [{ n: 'Pago de luz', mes: '2026-11', e: 'vigente' }, { n: 'Pago de agua', mes: '2026-12', e: 'vigente' }, { n: 'Pago de luz', mes: '2026-12', e: 'anulado' }];
  const defs = [{ k: 'mes', pasa: (x, v) => x.mes === v }, { k: 'estado', pasa: (x, v) => x.e === v }];
  const con = o => filtrar(filas, { texto: x => x.n, defs, ...o });
  assert.equal(con({}).length, 3);
  assert.equal(con({}), filas, 'sin nada elegido se devuelve la misma lista, sin copiarla');
  assert.equal(con({ buscado: 'luz' }).length, 2);
  assert.equal(con({ buscado: 'luz', elegido: { mes: '2026-12' } }).length, 1);
  assert.equal(con({ elegido: { mes: '2026-12', estado: 'vigente' } })[0].n, 'Pago de agua');
  assert.equal(con({ elegido: { mes: '', estado: null } }).length, 3, 'un filtro vacío es «todos»');
  assert.equal(con({ elegido: { otro: 'x' } }).length, 3, 'un filtro que la lista no tiene no la vacía');
  assert.equal(con({ buscado: 'gas' }).length, 0);
});

test('una lista puede traer su propia forma de buscar (el teléfono de una persona)', () => {
  const personas = [{ nombre: 'Ana', tel: '+56911112222' }, { nombre: 'Beto', tel: '+56933334444' }];
  const r = filtrar(personas, { buscado: '1111 2222', coincideCon: (p, q) => p.tel.includes(q.replace(/\D/g, '')) });
  assert.deepEqual(r.map(p => p.nombre), ['Ana']);
});

test('los meses de una lista salen de sus fechas, del más nuevo al más antiguo', () => {
  assert.deepEqual(mesesDe(['2026-11-03', '2026-12-01', '2026-11-28', null, '', 'sin fecha', '2025-01-15T10:00:00Z']), ['2026-12', '2026-11', '2025-01']);
  assert.deepEqual(mesesDe([]), []);
  assert.deepEqual(mesesEntre('2026-10', '2027-02'), ['2027-02', '2027-01', '2026-12', '2026-11', '2026-10']);
  assert.deepEqual(mesesEntre('2026-12', '2026-12'), ['2026-12']);
  assert.deepEqual(mesesEntre('2027-03', '2026-12'), ['2026-12'], 'si el inicio es posterior, queda el mes actual');
  assert.deepEqual(mesesEntre(null, '2026-12'), ['2026-12']);
  assert.equal(mesesEntre('2020-01', '2026-12').length, 84);
});

test('un mes de Chile va de medianoche a medianoche de Santiago, también con el cambio de hora', () => {
  // verano (−03): diciembre parte a las 03:00 UTC
  assert.equal(medianocheChile('2026-12-01').toISOString(), '2026-12-01T03:00:00.000Z');
  // invierno (−04): julio parte a las 04:00 UTC
  assert.equal(medianocheChile('2026-07-01').toISOString(), '2026-07-01T04:00:00.000Z');
  assert.deepEqual(rangoMes('2026-12'), ['2026-12-01T03:00:00.000Z', '2027-01-01T03:00:00.000Z']);
  assert.deepEqual(rangoMes('2026-07'), ['2026-07-01T04:00:00.000Z', '2026-08-01T04:00:00.000Z']);
  // abril: el mes parte en horario de verano y termina en el de invierno
  assert.deepEqual(rangoMes('2026-04'), ['2026-04-01T03:00:00.000Z', '2026-05-01T04:00:00.000Z']);
  // un registro de las 23:30 del 30 de noviembre (hora de Chile) es de noviembre, aunque en UTC ya sea diciembre
  const [d, h] = rangoMes('2026-11'), t = '2026-12-01T02:30:00.000Z';
  assert.ok(t >= d && t < h);
  // el día en que se adelanta la hora la medianoche no existe: vale el primer instante de ese día
  const cambio = medianocheChile('2026-09-06');
  assert.equal(cambio.toLocaleString('sv-SE', { timeZone: 'America/Santiago' }).slice(0, 10), '2026-09-06');
  assert.ok(new Date(cambio - 1000).toLocaleString('sv-SE', { timeZone: 'America/Santiago' }).startsWith('2026-09-05'), 'un segundo antes todavía es el día anterior');
});

// «node --check archivo.js» da por bueno un módulo roto: lo lee como programa clásico, ve un «import» y no sigue.
// Aquí cada archivo de la app se revisa como lo que es, un módulo.
test('cada archivo de la app es un módulo que el navegador puede leer', () => {
  for (const f of ['app.js', 'validar.js', 'guia.js', 'recorrido.js', 'iconos.js', 'listas.js', 'controles.js', 'comprobantes.js', 'cartola.js']) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(WEB + f), encoding: 'utf8' });
    assert.equal(r.status, 0, `${f} no se puede leer como módulo:\n${r.stderr.split('\n').slice(0, 6).join('\n')}`);
  }
  const roto = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: "import { a } from './x.js';\nconst n = 1;\nconst n = 2;\n", encoding: 'utf8' });
  assert.notEqual(roto.status, 0, 'la revisión debe rechazar un nombre declarado dos veces');
});

test('el mes se elige de una lista: la app no usa el campo de mes, que Firefox y Safari de escritorio muestran como una casilla de texto', () => {
  for (const f of ['app.js', 'index.html']) assert.ok(!/type=["']?month/i.test(fs.readFileSync(WEB + f, 'utf8')), `${f} usa <input type="month">`);
});

test('las horas de la base se escriben en hora de Chile, en verano y en invierno', async () => {
  const { horaChile, esInstante } = await import('../web/listas.js');
  assert.equal(horaChile('2026-12-15T16:00:00+00:00'), '2026-12-15 13:00:00', 'el culto de las 13:00 no sale a las 16:00');
  assert.equal(horaChile('2026-12-15 13:00:00-03'), '2026-12-15 13:00:00', 'lo que ya viene en hora de Chile queda igual');
  assert.equal(horaChile('2026-07-15T17:00:00.123456Z'), '2026-07-15 13:00:00', 'en invierno Chile está a −4');
  assert.equal(horaChile('2027-01-01T02:30:00+00:00'), '2026-12-31 23:30:00', 'pasada la medianoche UTC sigue siendo el 31 en Chile');
  for (const v of ['2026-12-15', 'Ofrenda', 1500, null, '']) assert.equal(horaChile(v), v, `${v} no es una hora y no se toca`);
  assert.equal(esInstante('2026-12-15'), false);
});

test('la dirección principal se escribe siempre igual y solo vale si es https', () => {
  assert.equal(direccionPrincipal('https://tesoreria.iglesia.cl'), 'https://tesoreria.iglesia.cl/');
  assert.equal(direccionPrincipal(' https://Tesoreria.Iglesia.cl/app '), 'https://tesoreria.iglesia.cl/app/');
  for (const malo of ['', null, undefined, 'tesoreria.iglesia.cl', 'http://tesoreria.iglesia.cl', 'https://u:c@tesoreria.iglesia.cl', 'https://tesoreria.iglesia.cl/?x=1', 'https://tesoreria.iglesia.cl/#v=1', 'javascript:alert(1)'])
    assert.equal(direccionPrincipal(malo), '', `«${malo}» no debería contar como dirección`);
});

test('quien abre la app en la dirección antigua pasa a la principal con el mismo enlace', () => {
  const p = 'https://tesoreria.iglesia.cl/';
  assert.equal(destinoTraslado(p, 'https://tesoreria-iar.pages.dev/#v=AB12'), p + '#v=AB12', 'el recibo verificable sigue abriendo');
  assert.equal(destinoTraslado(p, 'https://tesoreria-iar.pages.dev/'), p);
  assert.equal(destinoTraslado(p, 'https://tesoreria-iar.pages.dev/index.html#avance'), p + '#avance');
  assert.equal(destinoTraslado(p, 'https://tesoreria.iglesia.cl/#inicio'), '', 'en la principal no se mueve');
  assert.equal(destinoTraslado('', 'https://tesoreria-iar.pages.dev/'), '', 'sin principal no se mueve');
  for (const prueba of ['http://localhost:8080/', 'http://127.0.0.1/', 'https://353b2252.tesoreria-iar.pages.dev/', 'https://aviso-con-ley.tesoreria-iar.pages.dev/#v=1'])
    assert.equal(destinoTraslado(p, prueba), '', `${prueba} es una prueba: no se mueve`);
});

test('la base guarda solo códigos: ninguna tabla guarda una dirección completa salvo la de Configuración', () => {
  const sql = fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const cols = [...sql.matchAll(/^\s+(\w*(?:url|enlace|link|href)\w*)\s+text\b/gim)].map(m => m[1]);
  assert.deepEqual([...new Set(cols)], ['url_publica'], 'una columna nueva guarda direcciones: guarda el código y arma el enlace al mostrarlo');
});

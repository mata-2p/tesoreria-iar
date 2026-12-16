// La guía (web/guia.js) tiene que decir la verdad sobre la app: los mismos roles, pantallas y botones.
// Si alguien cambia el nombre de un botón o agrega una pantalla y no actualiza la guía, estas pruebas fallan.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ORDEN_ROLES, ROLES_GUIA, PROCESOS, GLOSARIO, GUIA_VISTA, RECORRIDO_INICIO, VISTA_PARA, VISTA_BOTON, proceso, rolesDeGuia, procesosDe, puedeHacer } from '../web/guia.js';
import { guiaMarkdown } from '../scripts/guia-md.mjs';

const app = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const rolesApp = Object.fromEntries([...app.match(/^const ROLES = \{([^}]*)\};/m)[1].matchAll(/(\w+): '([^']+)'/g)].map(m => [m[1], m[2]]));
const vistasApp = Object.fromEntries([...app.match(/^const VIEWS = \(\) => \{([\s\S]*?)^\};/m)[1].matchAll(/\['([a-z]+)', '([^']+)'\]/g)].map(m => [m[1], m[2]]));
const frase = (t, max, que) => { assert.ok(t && t.length <= max, `${que}: muy larga (${t?.length} de ${max}): ${t}`); assert.match(t, /^[A-ZÁÉÍÓÚÑ«¿]/, `${que}: no empieza con mayúscula: ${t}`); assert.match(t, /[.?»]$/, `${que}: no termina en punto: ${t}`); };

test('la guía cubre los mismos roles que la app, con los mismos nombres', () => {
  assert.deepEqual(Object.keys(ROLES_GUIA).sort(), Object.keys(rolesApp).sort());
  assert.deepEqual([...ORDEN_ROLES].sort(), Object.keys(rolesApp).sort());
  for (const [r, g] of Object.entries(ROLES_GUIA)) assert.equal(g.titulo, rolesApp[r], `el rol ${r} se llama distinto en la app`);
});

test('cada rol dice qué hace, su regla y sus tareas', () => {
  for (const [r, g] of Object.entries(ROLES_GUIA)) {
    frase(g.frase, 110, `frase de ${r}`); frase(g.regla, 150, `regla de ${r}`);
    assert.ok(g.haces.length >= 2 && g.haces.length <= 5, `${r}: entre 2 y 5 cosas que hace`); g.haces.forEach(x => frase(x, 120, `${r} hace`));
    g.ritmo.forEach(([c, q]) => { assert.ok(c.length <= 40, c); frase(q, 130, `ritmo de ${r}`); });
    assert.ok(g.procesos.length >= 1, `${r} no tiene tareas`);
    for (const id of g.procesos) { const p = proceso(id); assert.ok(p, `${r}: la tarea ${id} no existe`); assert.ok(p.roles.includes(r), `${r} tiene en su lista «${p.titulo}», que no puede hacer`); }
    assert.equal(new Set(g.procesos).size, g.procesos.length, `${r} repite una tarea`);
  }
});

test('cada tarea está en la lista de todos los roles que pueden hacerla', () => {
  for (const p of PROCESOS) for (const r of p.roles) assert.ok(ROLES_GUIA[r].procesos.includes(p.id), `«${p.titulo}» falta en la lista de ${r}`);
  assert.equal(new Set(PROCESOS.map(p => p.id)).size, PROCESOS.length, 'hay una tarea repetida');
});

test('cada tarea tiene pocos pasos, cortos, con su cuándo y su porqué', () => {
  for (const p of PROCESOS) {
    assert.ok(p.titulo.length <= 45, `título largo: ${p.titulo}`); frase(p.cuando, 90, `cuándo de ${p.id}`); frase(p.porque, 130, `porqué de ${p.id}`);
    assert.ok(p.pasos.length >= 3 && p.pasos.length <= 5, `${p.id}: entre 3 y 5 pasos (tiene ${p.pasos.length})`);
    p.pasos.forEach(x => frase(x, 135, `paso de ${p.id}`));
    if (p.nota) frase(p.nota, 130, `nota de ${p.id}`);
  }
});

test('el botón de cada tarea abre algo que existe en la app y se llama igual', () => {
  for (const p of PROCESOS) {
    if (!p.accion) continue;
    const [tipo, id, texto] = p.accion;
    if (tipo === 'm') { assert.ok(app.includes(`MODALS['${id}'] = `), `${p.id}: no existe el formulario ${id}`); assert.ok(app.includes(`>${texto}<`), `${p.id}: en la app no hay un botón «${texto}»`); }
    else { assert.equal(tipo, 'v'); assert.ok(vistasApp[id], `${p.id}: no existe la pantalla ${id}`); assert.equal(texto, 'Ir a ' + vistasApp[id], `${p.id}: el botón debe llamarse como la pantalla`); }
  }
});

test('todo botón o pantalla que la guía nombra entre «» existe con ese nombre en la app', () => {
  const nombres = new Set(PROCESOS.flatMap(p => [...p.pasos, p.cuando]).flatMap(t => [...t.matchAll(/«([^»]+)»/g)].map(m => m[1])));
  assert.ok(nombres.size >= 15);
  for (const n of nombres) assert.ok(app.includes(`>${n}<`) || app.includes(`'${n}'`), `la guía nombra «${n}», que no aparece así en la app`);
});

test('cada pantalla de la app tiene su ayuda', () => {
  for (const [k, nombre] of Object.entries(vistasApp)) assert.ok(GUIA_VISTA[k], `la pantalla ${nombre} (${k}) no tiene ayuda en GUIA_VISTA`);
  for (const [k, g] of Object.entries(GUIA_VISTA)) {
    assert.ok(vistasApp[k], `GUIA_VISTA tiene ${k}, que no es una pantalla`);
    g.procesos.forEach(id => assert.ok(proceso(id), `${k}: tarea desconocida ${id}`)); g.palabras.forEach(w => assert.ok(GLOSARIO[w], `${k}: palabra desconocida ${w}`));
    if (k !== 'guia') assert.ok(g.procesos.length + g.palabras.length > 0, `la ayuda de ${k} está vacía`);
  }
});

test('el recorrido de primera vez apunta a bloques que existen y explica cada uno en una frase corta', () => {
  const pagina = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8') + app;
  assert.ok(RECORRIDO_INICIO.length >= 5 && RECORRIDO_INICIO.length <= 8);
  for (const p of RECORRIDO_INICIO) {
    assert.ok(p.titulo.length <= 30, `título largo: ${p.titulo}`); frase(p.texto, 130, `parada «${p.titulo}»`);
    const ancla = p.sel.match(/data-t="(\w+)"/)?.[1] ?? p.sel.split(' ').pop().replace(/^[#.]/, '');
    assert.ok(new RegExp(`data-t="${ancla}"|id="${ancla}"|class="[^"]*\\b${ancla}\\b`).test(pagina), `la parada «${p.titulo}» apunta a ${p.sel}, que no existe en la app`);
  }
  assert.equal(RECORRIDO_INICIO.at(-1).sel, '#ayuda', 'el recorrido termina mostrando dónde está la ayuda');
});

test('cada pantalla dice para qué sirve, y su botón principal existe', () => {
  for (const [k, nombre] of Object.entries(vistasApp)) frase(VISTA_PARA[k], 90, `para qué sirve ${nombre}`);
  for (const k of Object.keys(VISTA_PARA)) assert.ok(vistasApp[k], `VISTA_PARA tiene ${k}, que no es una pantalla`);
  for (const [k, [id, texto]] of Object.entries(VISTA_BOTON)) {
    assert.ok(vistasApp[k], `VISTA_BOTON tiene ${k}, que no es una pantalla`); frase(texto, 110, `botón de ${k}`);
    assert.ok(app.includes(`MODALS['${id}'] = `) && app.includes(`data-a="m" data-id="${id}"`), `${k}: no hay un botón que abra ${id}`);
  }
});

test('el glosario explica cada palabra en una o dos frases', () => {
  assert.ok(Object.keys(GLOSARIO).length >= 25);
  for (const [k, [t, d]] of Object.entries(GLOSARIO)) { assert.ok(t.length <= 24, t); frase(d, 150, `definición de ${k}`); }
  assert.equal(new Set(Object.values(GLOSARIO).map(x => x[0])).size, Object.keys(GLOSARIO).length, 'hay una palabra repetida');
});

test('quien no tiene rol en la tesorería es aportante; los roles van en el orden de la guía', () => {
  assert.deepEqual(rolesDeGuia([]), ['aportante']); assert.deepEqual(rolesDeGuia(undefined), ['aportante']); assert.deepEqual(rolesDeGuia(['aportante']), ['aportante']);
  assert.deepEqual(rolesDeGuia(['contador', 'tesorero']), ['tesorero', 'contador']);
  const p = procesosDe(['contador', 'tesorero']).map(x => x.id);
  assert.equal(new Set(p).size, p.length); assert.equal(p[0], 'recibir-conteo'); assert.ok(p.includes('contar-ofrenda'));
  assert.equal(puedeHacer(proceso('cerrar-mes'), ['aprobador']), true); assert.equal(puedeHacer(proceso('cerrar-mes'), ['contador']), false);
  assert.equal(puedeHacer(proceso('mis-aportes'), []), true); assert.equal(proceso('no-existe'), null);
});

test('docs/guia-de-uso.md está al día con la guía de la app', () => {
  assert.equal(fs.readFileSync(new URL('../docs/guia-de-uso.md', import.meta.url), 'utf8'), guiaMarkdown(), 'ejecuta: node scripts/guia-md.mjs');
});

test('el aviso de datos tiene versión, resumen y detalle, y las pruebas del navegador lo dan por aceptado en esa versión', async () => {
  const { AVISO_DATOS } = await import('../web/guia.js');
  const fs = await import('node:fs');
  assert.match(AVISO_DATOS.version, /^\d{4}-\d{2}(\.\d+)?$/);
  assert.ok(AVISO_DATOS.resumen.length >= 4 && AVISO_DATOS.resumen.every(x => x.length <= 200), 'el resumen va en frases cortas');
  for (const t of ['Quién es responsable', 'Qué datos', 'Para qué', 'Quién los ve', 'Por cuánto tiempo', 'Tus derechos']) assert.ok(AVISO_DATOS.detalle.some(([x]) => x === t), 'falta en el detalle: ' + t);
  assert.ok(AVISO_DATOS.resumen.some(x => /dato sensible/.test(x)), 'dice que aportar a una iglesia revela la fe, un dato sensible');
  assert.ok(AVISO_DATOS.resumen.some(x => /retirar/.test(x) && /Mi cuenta/.test(x)), 'dice cómo retirar la autorización');
  assert.ok(AVISO_DATOS.resumen.some(x => /Ley 19\.628/.test(x) && /exige/.test(x)), 'el resumen dice qué ley pide la autorización');
  const ley = AVISO_DATOS.detalle.find(([t]) => t === 'Qué dice la ley');
  assert.ok(ley && /artículo 4/.test(ley[1]) && /artículo 10/.test(ley[1]) && /Ley 21\.719/.test(ley[1]) && /15 de octubre de 2027/.test(ley[1]), 'el detalle cita los artículos y la fecha de la reforma');
  assert.deepEqual(AVISO_DATOS.leyes.map(([n]) => n), ['Ley 19.628', 'Ley 21.719']);
  for (const [, u] of AVISO_DATOS.leyes) assert.match(u, /^https:\/\/www\.bcn\.cl\/leychile\//, 'las leyes enlazan al texto oficial en bcn.cl');
  for (const f of ['tests/navegador/muestra.sql', 'tests/navegador/recien.sql']) assert.ok(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes(`'${AVISO_DATOS.version}', repeat('0', 64), 'acepta'`), `${f} debe dar por aceptada la versión ${AVISO_DATOS.version}`);
  for (const f of ['tests/navegador/muestra.sql', 'tests/navegador/recien.sql']) for (const [, v] of fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').matchAll(/version = '([^']*)'/g)) assert.equal(v, AVISO_DATOS.version, `${f} compara con otra versión del aviso`);
});

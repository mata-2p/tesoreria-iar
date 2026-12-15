// Íconos de la app: propios, sin nada que se ejecute, y nunca solos.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { ICONOS, ico, hayIcono } from '../web/iconos.js';
const WEB = new URL('../web/', import.meta.url).pathname;
const app = fs.readFileSync(WEB + 'app.js', 'utf8'), css = fs.readFileSync(WEB + 'styles.css', 'utf8');

test('cada ícono es solo dibujo: figuras simples, sin enlaces, estilos ni nada que se ejecute', () => {
  assert.ok(ICONOS.length >= 20, 'hay un juego completo de íconos');
  for (const n of ICONOS) {
    const svg = ico(n);
    assert.match(svg, /^<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">.+<\/svg>$/, `${n}: va en la grilla de 24 y oculto a los lectores de pantalla`);
    const dentro = svg.replace(/^<svg[^>]*>|<\/svg>$/g, '');
    for (const m of dentro.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
      assert.ok(['path', 'circle', 'rect', 'ellipse'].includes(m[2]), `${n}: usa <${m[2]}>, que no es una figura simple`);
      for (const a of m[3].matchAll(/([\w:-]+)=/g)) assert.ok(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height'].includes(a[1]), `${n}: el atributo ${a[1]} no es de dibujo`);
    }
    assert.doesNotMatch(dentro, /https?:|url\(|javascript:|<script|style=|fill=|stroke=/i, `${n}: el color y el trazo los pone la hoja de estilos, no el dibujo`);
  }
});

test('un nombre que no existe no dibuja nada, en vez de romper la pantalla', () => {
  assert.equal(ico('no-existe'), ''); assert.equal(hayIcono('no-existe'), false); assert.equal(hayIcono('conteo'), true);
});

test('todo ícono que la app pide por su nombre existe', () => {
  const pedidos = [...app.matchAll(/\bico\('([\w-]+)'\)/g)].map(m => m[1]);
  assert.ok(pedidos.length >= 8, 'la app usa los íconos');
  for (const n of pedidos) assert.ok(hayIcono(n), `la app pide el ícono «${n}», que no está en web/iconos.js`);
});

test('cada sección del menú y cada pantalla tiene su ícono', () => {
  const grupos = [...app.match(/const GRUPOS = (\[\[.*?\]\]\]);/s)[1].matchAll(/\['(\w+)', '[^']+', \[([^\]]*)\]\]/g)];
  assert.equal(grupos.length, 5, 'se leyeron las cinco secciones del menú');
  for (const g of grupos) { assert.ok(hayIcono(g[1]), `la sección «${g[1]}» no tiene ícono`); for (const v of g[2].matchAll(/'(\w+)'/g)) assert.ok(hayIcono(v[1]), `la pantalla «${v[1]}» no tiene ícono`); }
  const vistas = [...app.slice(app.indexOf('const VIEWS'), app.indexOf('const GRUPOS')).matchAll(/\['(\w+)', '[^']+'\]/g)].map(m => m[1]);
  assert.ok(vistas.length >= 18, 'se leyeron las pantallas');
  for (const v of vistas) assert.ok(hayIcono(v), `la pantalla «${v}» no tiene ícono`);
});

test('el ícono toma el color del texto y no se achica ni se estira', () => {
  const r = css.match(/\.ico\{([^}]*)\}/)?.[1] || '';
  for (const p of ['fill:none', 'stroke:currentColor', 'flex:none', 'stroke-linecap:round']) assert.ok(r.includes(p), `la clase .ico debe llevar ${p}`);
});

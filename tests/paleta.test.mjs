// Comprueba que la paleta de web/styles.css cumple el contraste WCAG 2.2 AA en modo claro y oscuro.
// Si alguien cambia un color y deja un texto ilegible, esta prueba falla. Correr: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8');
const bloque = re => Object.fromEntries([...(re.exec(css)?.[1] || '').matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)].map(m => [m[1], m[2]]));
const claro = bloque(/:root\{([\s\S]*?)\n\}/), oscuro = { ...claro, ...bloque(/prefers-color-scheme:dark\)\{:root\{([\s\S]*?)\}\}/) };
const lum = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// [color de texto o borde, fondo, mínimo]: 4.5 para texto, 3 para bordes de campos y el anillo de foco
const PARES = [['tinta', 'papel', 4.5], ['tinta', 'superficie', 4.5], ['tinta-2', 'papel', 4.5], ['tinta-2', 'superficie', 4.5], ['sobre-marca', 'marca', 4.5], ['sobre-marca-2', 'marca', 4.5],
  ['sobre-accion', 'accion', 4.5], ['enlace', 'papel', 4.5], ['enlace', 'superficie', 4.5], ['papel', 'enlace', 4.5], ['ok', 'papel', 4.5], ['ok', 'superficie', 4.5], ['alerta', 'papel', 4.5], ['alerta', 'superficie', 4.5],
  ['sobre-atencion', 'atencion', 4.5], ['aviso-tinta', 'aviso-fondo', 4.5], ['tinta', 'alerta-fondo', 4.5], ['tinta', 'nota', 4.5], ['tinta', 'nota-ok', 4.5], ['papel', 'tinta', 4.5],
  ['foco', 'papel', 3], ['foco', 'superficie', 3], ['sobre-marca', 'marca', 3], ['borde-campo', 'papel', 3], ['borde-campo', 'superficie', 3]];

for (const [nombre, P] of [['claro', claro], ['oscuro', oscuro]]) {
  test(`Paleta en modo ${nombre}: contraste suficiente`, () => {
    assert.ok(Object.keys(P).length >= 20, 'se leyeron las variables de color');
    for (const [a, b, minimo] of PARES) {
      assert.ok(P[a] && P[b], `faltan --${a} o --${b}`);
      const c = contraste(P[a], P[b]);
      assert.ok(c >= minimo, `--${a} (${P[a]}) sobre --${b} (${P[b]}) da ${c.toFixed(2)}:1 y necesita ${minimo}:1`);
    }
  });
}
test('El color del navegador y de los íconos es el de la marca', () => {
  const html = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8'), man = JSON.parse(fs.readFileSync(new URL('../web/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.ok(html.includes(`content="${claro.marca}" media="(prefers-color-scheme: light)"`), 'theme-color claro');
  assert.ok(html.includes(`content="${oscuro.marca}" media="(prefers-color-scheme: dark)"`), 'theme-color oscuro');
  assert.equal(man.theme_color, claro.marca); assert.equal(man.background_color, claro.marca);
});

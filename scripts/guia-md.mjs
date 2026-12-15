#!/usr/bin/env node
// Arma docs/guia-de-uso.md desde web/guia.js, que es el único lugar donde está escrita la guía.
// Uso: node scripts/guia-md.mjs            escribe el documento
//      node scripts/guia-md.mjs --revisar  termina con error si el documento no está al día (lo usa la prueba)
import fs from 'node:fs';
import { ORDEN_ROLES, ROLES_GUIA, PROCESOS, GLOSARIO, proceso } from '../web/guia.js';

const ancla = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 -]/g, '').trim().replace(/\s+/g, '-');
export function guiaMarkdown() {
  const l = [];
  l.push('# Guía de uso', '',
    '> Este documento se arma solo desde `web/guia.js`. No lo edites a mano: cambia ese archivo y ejecuta `node scripts/guia-md.mjs`.', '',
    'La misma guía está dentro de la app, siempre a mano:', '',
    '- **Inicio** dice qué te toca hacer ahora según tu rol, y la primera vez te explica por dónde empezar.',
    '- El botón **Ayuda**, arriba en todas las pantallas, muestra paso a paso lo que se hace en esa pantalla y qué significan sus palabras.',
    '- La pantalla **Guía** reúne todo: tu rol, los demás roles, cada tarea y el glosario.', '',
    'No hace falta saber de contabilidad. Cada tarea tiene pocos pasos, dice cuándo se hace y por qué importa.', '',
    '## Quién hace qué', '',
    'Cada tarea la hace una persona distinta a propósito: una cuenta, otra registra, otra aprueba y otra revisa. Así nadie queda solo frente al dinero.', '',
    '| Rol | En una frase |', '|---|---|', ...ORDEN_ROLES.map(r => `| [${ROLES_GUIA[r].titulo}](#${ancla(ROLES_GUIA[r].titulo)}) | ${ROLES_GUIA[r].frase} |`), '');
  l.push('## Roles', '');
  for (const r of ORDEN_ROLES) {
    const g = ROLES_GUIA[r];
    l.push(`### ${g.titulo}`, '', g.frase, '', ...g.haces.map(x => `- ${x}`), '', `**La regla de oro.** ${g.regla}`, '');
    if (g.ritmo.length) l.push('| Cada cuánto | Qué |', '|---|---|', ...g.ritmo.map(([c, q]) => `| ${c} | ${q} |`), '');
    l.push('Tareas, en el orden en que conviene aprenderlas:', '', ...g.procesos.map(proceso).map((p, i) => `${i + 1}. [${p.titulo}](#${ancla(p.titulo)})`), '');
  }
  l.push('## Paso a paso', '');
  for (const p of PROCESOS) {
    l.push(`### ${p.titulo}`, '', `**Quién:** ${p.roles.map(r => ROLES_GUIA[r].titulo).join(', ')}.  `, `**Cuándo:** ${p.cuando}`, '', ...p.pasos.map((x, i) => `${i + 1}. ${x}`), '');
    if (p.nota) l.push(p.nota, '');
    l.push(`**Por qué importa:** ${p.porque}`, '');
  }
  l.push('## Palabras de la tesorería', '', '| Palabra | Qué significa |', '|---|---|',
    ...Object.values(GLOSARIO).sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([t, d]) => `| ${t} | ${d} |`), '');
  return l.join('\n');
}

const DOC = new URL('../docs/guia-de-uso.md', import.meta.url);
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const md = guiaMarkdown();
  if (process.argv.includes('--revisar')) {
    if (!fs.existsSync(DOC) || fs.readFileSync(DOC, 'utf8') !== md) { console.error('docs/guia-de-uso.md no está al día. Ejecuta: node scripts/guia-md.mjs'); process.exit(1); }
    console.log('docs/guia-de-uso.md está al día');
  } else { fs.writeFileSync(DOC, md); console.log('docs/guia-de-uso.md escrito:', md.split('\n').length, 'líneas'); }
}

// Descarga todos los archivos del bucket "respaldos" de Supabase a una carpeta local.
// Uso (lo corre el respaldo diario): SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/descargar-adjuntos.mjs carpeta
// La clave de servicio es secreta: va en los secretos del repositorio, nunca en el código.
// El repositorio es público y sus registros de Actions también: este script nunca escribe la dirección
// del proyecto, la clave ni los nombres de los archivos; solo cuenta y diagnostica.
import fs from 'node:fs/promises'; import path from 'node:path';
import { revisarSecretos } from './secretos-supabase.mjs';
const OUT = process.argv[2] || 'adjuntos';
const crudo = (process.env.SUPABASE_URL || '').trim(), KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
if (!crudo || !KEY) { console.log('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY: no se descargan adjuntos.'); process.exit(0); }

// Lo que responde Storage al fallar, sin datos del proyecto: solo el código y el mensaje del servicio.
async function motivo(r) {
  let m = '';
  try { const j = await r.json(); m = String(j.message || j.error || j.msg || '').slice(0, 120); } catch { /* sin cuerpo JSON */ }
  return `HTTP ${r.status}${m ? ' (' + m + ')' : ''}`;
}

const problemas = revisarSecretos(crudo, KEY);
if (problemas.length) { for (const x of problemas) console.error('Secreto mal configurado: ' + x); process.exit(2); }
const BASE = crudo.replace(/\/+$/, '');
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };
async function listar(prefix) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`${BASE}/storage/v1/object/list/respaldos`, { method: 'POST', headers: H, body: JSON.stringify({ prefix, limit: 1000, offset }) });
    if (!r.ok) throw new Error('No se pudo listar el espacio de archivos «respaldos»: ' + await motivo(r));
    const items = await r.json();
    for (const it of items) { const p = prefix ? prefix + '/' + it.name : it.name; if (it.id) out.push(p); else out.push(...await listar(p)); }
    if (items.length < 1000) return out;
  }
}
let archivos;
try { archivos = await listar(''); } catch (e) { console.error(e.message); process.exit(3); }
let n = 0, fallas = 0;
for (const p of archivos) {
  const r = await fetch(`${BASE}/storage/v1/object/respaldos/${p.split('/').map(encodeURIComponent).join('/')}`, { headers: H });
  if (!r.ok) { fallas++; console.error('No se pudo bajar un archivo: ' + await motivo(r)); continue; }
  const dest = path.join(OUT, p); await fs.mkdir(path.dirname(dest), { recursive: true }); await fs.writeFile(dest, Buffer.from(await r.arrayBuffer())); n++;
}
console.log(`Adjuntos descargados: ${n} de ${archivos.length}`);
if (fallas) process.exit(4);

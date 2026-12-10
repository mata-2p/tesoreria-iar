// Descarga todos los archivos del bucket "respaldos" de Supabase a una carpeta local.
// Uso (lo corre el respaldo diario): SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/descargar-adjuntos.mjs carpeta
// La clave de servicio es secreta: va en los secretos del repositorio, nunca en el código.
import fs from 'node:fs/promises'; import path from 'node:path';
const URL_ = process.env.SUPABASE_URL?.replace(/\/$/, ''), KEY = process.env.SUPABASE_SERVICE_KEY, OUT = process.argv[2] || 'adjuntos';
if (!URL_ || !KEY) { console.log('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY: no se descargan adjuntos.'); process.exit(0); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'content-type': 'application/json' };
async function listar(prefix) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`${URL_}/storage/v1/object/list/respaldos`, { method: 'POST', headers: H, body: JSON.stringify({ prefix, limit: 1000, offset }) });
    if (!r.ok) throw new Error('No se pudo listar: ' + r.status);
    const items = await r.json();
    for (const it of items) { const p = prefix ? prefix + '/' + it.name : it.name; if (it.id) out.push(p); else out.push(...await listar(p)); }
    if (items.length < 1000) return out;
  }
}
const archivos = await listar(''); let n = 0;
for (const p of archivos) {
  const r = await fetch(`${URL_}/storage/v1/object/respaldos/${p.split('/').map(encodeURIComponent).join('/')}`, { headers: H });
  if (!r.ok) { console.error('Falló', p, r.status); process.exitCode = 1; continue; }
  const dest = path.join(OUT, p); await fs.mkdir(path.dirname(dest), { recursive: true }); await fs.writeFile(dest, Buffer.from(await r.arrayBuffer())); n++;
}
console.log(`Adjuntos descargados: ${n} de ${archivos.length}`);

// Listas largas: una página a la vez, con buscador y filtros.
// Aquí está solo la lógica (qué filas pasan y cuáles van en la página); lo que se ve lo pinta app.js con lista().
// No importa nada, para poder probarla sola: tests/listas.test.mjs.

// Texto para comparar: sin tildes ni mayúsculas.
export const plano = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Lo buscado se parte en palabras y deben estar todas, en cualquier orden: «perez juan» encuentra a «Juan Antonio Pérez».
export function coincide(texto, buscado) {
  const t = plano(texto);
  return plano(buscado).split(/\s+/).filter(Boolean).every(p => t.includes(p));
}

// Filas por página. En el teléfono cada fila ocupa varias líneas: con 10 la página mide dos o tres pantallas.
export const porPagina = ancho => ancho <= 600 ? 10 : 25;

// Hasta cuántas filas van en una sola página: si para la segunda sobrarían muy pocas, no vale la pena partir la lista.
export const cabenEnUna = n => Math.floor(n * 1.2);

// Qué filas van en la página p (la primera es la 0). «fija» parte siempre de a n: lo usa la lista que se pide por páginas al servidor.
export function pagina(total, n, p, fija = false) {
  if (!fija && total <= cabenEnUna(n)) return { p: 0, pags: 1, desde: 0, hasta: total };
  const pags = Math.max(1, Math.ceil(total / n)), q = Math.min(Math.max(0, Math.trunc(+p) || 0), pags - 1);
  return { p: q, pags, desde: q * n, hasta: Math.min(total, q * n + n) };
}

// La página donde está la fila i: para abrir una lista en lo que importa (la próxima cuota, el saldo de hoy).
export const paginaDe = (i, total, n) => i < 0 || total <= cabenEnUna(n) ? 0 : Math.min(Math.floor(i / n), Math.ceil(total / n) - 1);

// Las filas que pasan lo buscado y los filtros elegidos.
// defs: [{ k, pasa(fila, valor) }] · elegido: { k: valor } (vacío = todos) · texto(fila): de dónde se busca · coincideCon(fila, buscado): búsqueda propia.
export function filtrar(filas, { buscado = '', texto = null, coincideCon = null, defs = [], elegido = {} } = {}) {
  const act = defs.filter(d => elegido[d.k] != null && elegido[d.k] !== '');
  const q = String(buscado ?? '').trim();
  if (!act.length && !q) return filas;
  return filas.filter(x => act.every(d => d.pasa(x, elegido[d.k])) && (!q || (coincideCon ? coincideCon(x, q) : coincide(texto ? texto(x) : '', q))));
}

// Los meses (AAAA-MM) que aparecen en unas fechas, del más nuevo al más antiguo, sin repetir.
export const mesesDe = fechas => [...new Set(fechas.map(f => String(f ?? '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();

// Todos los meses entre dos, ambos incluidos, del más nuevo al más antiguo.
export function mesesEntre(desde, hasta) {
  const ok = m => /^\d{4}-\d{2}$/.test(String(m ?? ''));
  if (!ok(desde) || !ok(hasta) || desde > hasta) return ok(hasta) ? [hasta] : [];
  const l = []; let [a, m] = hasta.split('-').map(Number);
  for (let i = 0; i < 1200; i++) {
    const k = `${a}-${String(m).padStart(2, '0')}`; l.push(k);
    if (k === desde) break;
    if (--m === 0) { m = 12; a--; }
  }
  return l;
}

const enChile = t => t.toLocaleString('sv-SE', { timeZone: 'America/Santiago' });   // «2026-12-01 00:00:00»

// La medianoche de Chile continental de un día (AAAA-MM-DD), como instante.
// Chile usa −04 en invierno y −03 en verano. El día en que se adelanta la hora la medianoche no existe: vale el primer instante de ese día.
export function medianocheChile(dia) {
  for (const o of ['-03:00', '-04:00']) { const t = new Date(`${dia}T00:00:00${o}`); if (enChile(t) === `${dia} 00:00:00`) return t; }
  return new Date(`${dia}T00:00:00-04:00`);
}

// Entre qué instantes cae un mes de Chile: desde el primero (incluido) hasta el segundo (sin incluirlo).
export function rangoMes(mes) {
  const [a, m] = mes.split('-').map(Number), sig = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
  return [medianocheChile(`${mes}-01`).toISOString(), medianocheChile(`${sig}-01`).toISOString()];
}

// Una hora guardada por la base (instante con zona, como «2026-12-15T16:00:00+00:00») escrita en hora de Chile:
// «2026-12-15 13:00:00». Así se lee en una exportación o en un informe, igual que en la app. Lo que no es un instante queda igual.
const INSTANTE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/;
export const esInstante = v => typeof v === 'string' && INSTANTE.test(v);
export const horaChile = v => { if (!esInstante(v)) return v; const t = new Date(v.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00')); return isNaN(t) ? v : enChile(t); };

// Dirección principal de la app (DIRECCION_PRINCIPAL en config.js). Queda como «https://host/ruta/»; cualquier otra cosa no cuenta ('').
export function direccionPrincipal(v) {
  try { const u = new URL(String(v ?? '').trim()); if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return ''; return u.origin + u.pathname.replace(/\/?$/, '/'); }
  catch { return ''; }
}
// Adónde llevar a quien abrió la app en otra dirección (la antigua): a la principal, con el mismo enlace (#v=…, #e=…, #avance).
// '' si ya está en la principal, si no hay principal, o si es una prueba (este computador o una vista previa de Cloudflare, del tipo rama.proyecto.pages.dev).
export function destinoTraslado(principal, actual) {
  if (!principal) return '';
  let u; try { u = new URL(actual); } catch { return ''; }
  if (u.origin === new URL(principal).origin) return '';
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) || /^[^.]+\.[^.]+\.pages\.dev$/.test(u.hostname)) return '';
  return principal + u.hash;
}

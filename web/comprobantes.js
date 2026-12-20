// Comprobantes de la carga inicial: une cada archivo de la carpeta de la tesorería anterior con su movimiento.
// Solo lógica, sin tocar la página: tests/comprobantes.test.mjs la prueba con nombres como los reales.
//
// Cómo venía ordenada la carpeta, y con qué folio quedó cada fila en la carga (columna folio_original):
//  · Fondo general: una carpeta por mes («8_JUNIO_2025_Rev…») y cada archivo empieza con su número del mes
//    («13) Egreso – Boleto…», «12_Ingreso_Ofrenda…», «9 y 10) Informe…»).            → GEN-2025-06-13
//  · Programas radiales: «RADIO/…/3-MARZO 2024.png», el comprobante del pago del mes.   → RAD-2024-03-P
//    y los informes de aportes de cada mes («…/9.APORTES SEPTIEMBRE 2024.pdf»).          → RAD-2024-09-A
//  · Recibos del templo: las fotos de los talonarios («Recibos_templo_07_folios_025-028_…jpg», y las de la
//    segunda serie «Recibos_templo_91_serie2_folios_346-349_…jpg»), con su índice
//    INDICE_FOTOS_RECIBOS_TEMPLO.csv, que dice la serie y los folios de cada foto.       → TPL-R1-0025 … TPL-R1-0028
//  · Gastos de la compra del templo: «GASTOS CASA - IGLESIA/16) PIE POR COMPRA….pdf»,
//    numerados como en la planilla del templo. Si un número tuvo dos movimientos, van los dos. → TPL-E-16; TPL-E-07-1 y -2
//    Y dos declaraciones con su propio folio: la venta de enseres y la del préstamo interno.  → TPL-I-ENSERES, TPL-I-PRESTAMO
// Lo que no calza con ninguna fila se muestra aparte, con el motivo, para asignarlo a mano o dejarlo fuera.

export const TIPOS_OK = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };
export const MAX_BYTES = 10 * 1024 * 1024;   // el mismo tope del almacenamiento (supabase/schema.sql)

const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const plano = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dos = n => String(n).padStart(2, '0');

// El mes de una carpeta: «8_JUNIO_2025_Rev._17-11-2026», «5_MARZO 2025», «12_OCTUBRRE_2025» (así venía escrita).
export function mesDeCarpeta(nombre) {
  const m = plano(nombre).match(/^\s*\d+[\s_-]+([a-z]+?)[\s_-]+(\d{4})(?:\D|$)/);
  if (!m) return null;
  const mes = MESES[m[1]] || MESES[m[1].replace(/(.)\1/g, '$1')];   // «octubrre» → «octubre»
  return mes ? `${m[2]}-${dos(mes)}` : null;
}

// Los números con que empieza el nombre de un comprobante: «13) …» → [13]; «9 y 10 )) …» y «13_Y_14)…» → [9, 10] y [13, 14];
// «12_Ingreso…» → [12]. Un nombre que no empieza con su número no da nada.
export function numerosDelNombre(nombre) {
  const s = String(nombre ?? '').trim();
  let m = s.match(/^(\d{1,3})\s*[_ ]?\s*[yY]\s*[_ ]?\s*(\d{1,3})\s*\)+/);
  if (m) { const a = +m[1], b = +m[2]; return b >= a && b - a < 10 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a, b]; }
  m = s.match(/^(\d{1,3})\s*\)+/) || s.match(/^(\d{1,3})_(?=[A-Za-zÁÉÍÓÚáéíóúñÑ])/);
  return m ? [+m[1]] : [];
}

// Una fecha escrita en el nombre («…_04-12-2024.pdf», «… 17-11-24»): sirve para avisar si el archivo parece de otro mes.
export function fechaDelNombre(nombre) {
  const m = String(nombre ?? '').match(/(?:^|\D)(\d{1,2})[-_/.](\d{1,2})[-_/.](\d{4}|\d{2})(?:\D|$)/);
  if (!m) return null;
  const d = +m[1], mes = +m[2], a = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return d >= 1 && d <= 31 && mes >= 1 && mes <= 12 && a >= 2000 && a <= 2100 ? `${a}-${dos(mes)}-${dos(d)}` : null;
}

// El índice de las fotos de los talonarios: «Archivo nuevo» → { serie, folios }.
export function leerIndiceTalonarios(texto) {
  const l = String(texto ?? '').replace(/^﻿/, '').split(/\r?\n/).filter(x => x.trim());
  if (!l.length) return {};
  const sep = l[0].includes(';') ? ';' : ',', cab = l[0].split(sep).map(plano);
  const iA = cab.indexOf('archivo nuevo'), iS = cab.indexOf('serie'), iF = cab.indexOf('folios');
  if (iA < 0 || iF < 0) return {};
  const r = {};
  for (const fila of l.slice(1)) {
    const c = fila.split(sep);
    const folios = String(c[iF] ?? '').split(/[\s,]+/).filter(Boolean).map(Number).filter(n => n > 0);
    if (c[iA] && folios.length) r[c[iA].trim()] = { serie: +(c[iS] || 1) || 1, folios };
  }
  return r;
}

const ext = n => (String(n).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
const base = p => String(p).split('/').pop();
const id4 = n => String(n).padStart(4, '0');

// Une cada archivo con los folios de la carga que le corresponden.
// archivos: [{ ruta, nombre, bytes }] (ruta: la que da el navegador al elegir una carpeta, «CARPETA/8_JUNIO_2025/13) Boleta.pdf»)
// folios: Map folio_original → { id, fecha } de los movimientos importados · indice: leerIndiceTalonarios(...)
// Devuelve una fila por archivo: { ruta, nombre, bytes, folios: [...] que existen, motivo (si no calza), aviso (si conviene revisarlo) }.
export function unirComprobantes(archivos, folios, indice = {}) {
  const hay = f => folios.has(f);
  return archivos.map(a => {
    const nombre = a.nombre || base(a.ruta), partes = String(a.ruta || nombre).split('/'), x = ext(nombre);
    const r = { ruta: a.ruta || nombre, nombre, bytes: a.bytes || 0, folios: [], buscados: [], motivo: '', aviso: '' };
    if (nombre.startsWith('.') || /^(thumbs\.db|desktop\.ini)$/i.test(nombre)) { r.motivo = 'Archivo del sistema'; r.oculto = true; return r; }
    if (!TIPOS_OK[x]) { r.motivo = x === 'zip' ? 'Archivo comprimido: descomprímelo y elige la carpeta' : x === 'csv' && /indice/i.test(nombre) ? 'Índice de las fotos (se usa para unirlas)' : `Tipo .${x || '?'} no se puede adjuntar: guárdalo como PDF`; r.indice = /indice/i.test(nombre); return r; }
    if (r.bytes > MAX_BYTES && x === 'pdf') { r.motivo = 'Pesa más de 10 MB'; return r; }
    // recibos del templo: la foto del talonario
    const t = nombre.match(/recibos?_templo_\d+_(?:serie\d+_)?folios?_(\d+)(?:-(\d+))?/i);
    if (t) {
      const ix = indice[nombre], desde = +t[1], hasta = t[2] ? +t[2] : desde, serie = ix?.serie || +(nombre.match(/serie(\d+)/i)?.[1] || 1);
      const nums = ix?.folios || (hasta >= desde && hasta - desde < 50 ? Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i) : [desde]);
      r.buscados = nums.map(n => `TPL-R${serie}-${id4(n)}`);
      if (!ix) r.aviso = `Sin el índice de las fotos: se supuso la serie ${serie}`;
    } else if (/venta[_ ]enseres/i.test(nombre) && /iglesia|templo/i.test(nombre)) {
      r.buscados = ['TPL-I-ENSERES'];
    } else if (/declaracion[_ ]prestamo/i.test(plano(nombre))) {
      r.buscados = ['TPL-I-PRESTAMO'];
    } else if (partes.some(p => /^gastos casa\s*-\s*iglesia$/i.test(p.trim()))) {
      // gastos de la compra del templo: el número del archivo es el de la planilla del templo
      const nums = numerosDelNombre(nombre.replace(/^(\d{1,3})\)(?=\S)/, '$1) '));
      r.buscados = nums.flatMap(n => { const f = `TPL-E-${dos(n)}`; return hay(f) ? [f] : [...folios.keys()].filter(k => k.startsWith(f + '-')).sort(); });
      if (!nums.length) r.motivo = 'El nombre no empieza con su número de la planilla del templo';
      else if (!r.buscados.length) r.buscados = nums.map(n => `TPL-E-${dos(n)}`);
    } else if (partes.some(p => /^radio$/i.test(p)) || /radial/i.test(partes.join('/'))) {
      // programas radiales: «3-MARZO 2024.png» es el pago de ese mes; «3.APORTES MARZO 2024.pdf», los aportes del mes
      const m = plano(nombre).match(/^(\d{1,2})\s*-\s*([a-z]+)\s+(\d{4})/), a = plano(nombre).match(/^\d{1,2}\s*\.\s*aportes\s+([a-z]+)\s+(\d{4})/);
      if (m && MESES[m[2]]) r.buscados = [`RAD-${m[3]}-${dos(MESES[m[2]])}-P`];
      else if (a && MESES[a[1]]) r.buscados = [`RAD-${a[2]}-${dos(MESES[a[1]])}-A`];
    } else {
      // fondo general: el mes sale de la carpeta y el número, del nombre
      const mes = partes.slice(0, -1).map(mesDeCarpeta).filter(Boolean).pop(), nums = numerosDelNombre(nombre);
      if (mes && nums.length) r.buscados = nums.map(n => `GEN-${mes}-${dos(n)}`);
      else if (!mes) r.motivo = 'No está en una carpeta de mes';
      else r.motivo = 'El nombre no empieza con su número del mes';
    }
    r.folios = r.buscados.filter(hay);
    if (!r.motivo && !r.folios.length) r.motivo = r.buscados.length ? `No hay en la carga ${r.buscados.length === 1 ? 'un movimiento ' + r.buscados[0] : 'movimientos ' + r.buscados.join(', ')}` : 'No se reconoce el nombre';
    else if (r.folios.length && r.folios.length < r.buscados.length) r.aviso = [r.aviso, `Faltan en la carga: ${r.buscados.filter(f => !hay(f)).join(', ')}`].filter(Boolean).join('. ');
    // una fecha en el nombre muy lejos de la del movimiento: puede estar en la carpeta de otro mes
    const fn = fechaDelNombre(nombre), fm = r.folios.length ? folios.get(r.folios[0]).fecha : null;
    if (fn && fm && Math.abs(Date.parse(fn) - Date.parse(fm)) > 45 * 864e5 && !r.aviso) r.aviso = `El nombre dice ${fn.split('-').reverse().join('-')} y el movimiento es del ${String(fm).slice(0, 10).split('-').reverse().join('-')}`;
    return r;
  });
}

// Lo que se sube: un archivo por cada movimiento con el que calza, sin repetir lo que ese movimiento ya tiene con el mismo nombre.
// yaTiene(idMovimiento, nombre) → true si ya está adjunto.
export function planDeSubida(filas, folios, yaTiene = () => false) {
  const subir = [], repetidos = [];
  for (const f of filas) for (const fo of f.folios) {
    const m = folios.get(fo);
    (yaTiene(m.id, f.nombre) ? repetidos : subir).push({ fila: f, folio: fo, movimiento: m.id });
  }
  return { subir, repetidos };
}

// Fotos más livianas antes de subirlas, sin que dejen de leerse: el lado mayor queda en 2.000 px (una boleta o un
// talonario se sigue leyendo entero) y se guarda en WebP, o en JPEG si el navegador no sabe escribir WebP.
// Si lo achicado no pesa menos que el original, se sube el original. Los PDF se suben tal cual.
export const LADO_MAX = 2000, DESDE_BYTES = 250 * 1024;
export const medidaFinal = (ancho, alto, lado = LADO_MAX) => { const k = Math.min(1, lado / Math.max(ancho, alto, 1)); return [Math.max(1, Math.round(ancho * k)), Math.max(1, Math.round(alto * k))]; };
export const nombreComprimido = (nombre, tipo) => String(nombre || 'foto').replace(/\.[^./]+$/, '') + (tipo === 'image/webp' ? '.webp' : '.jpg');
let conWebp = null;
const escribeWebp = () => conWebp ??= new Promise(r => { const c = document.createElement('canvas'); c.width = c.height = 2; c.toBlob(b => r(!!b && b.type === 'image/webp'), 'image/webp', 0.8); });
const hechas = new WeakMap();   // un mismo archivo que va a varios movimientos se achica una sola vez
export function comprimir(f) {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < DESDE_BYTES) return Promise.resolve(f);
  if (!hechas.has(f)) hechas.set(f, (async () => {
    try {
      const bm = await createImageBitmap(f, { imageOrientation: 'from-image' }), [w, h] = medidaFinal(bm.width, bm.height);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, w, h); bm.close?.();
      const tipo = await escribeWebp() ? 'image/webp' : 'image/jpeg';
      const b = await new Promise(r => c.toBlob(r, tipo, tipo === 'image/webp' ? 0.82 : 0.85));
      return b && b.size < f.size ? new File([b], nombreComprimido(f.name, tipo), { type: tipo, lastModified: f.lastModified }) : f;
    } catch { return f; }
  })());
  return hechas.get(f);
}

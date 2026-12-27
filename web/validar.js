// Validaciones y mensajes en español. No usa la página ni la red: se prueba con `node --test tests/validar.test.mjs`.
// La app valida aquí antes de enviar; la base de datos aplica las mismas reglas (supabase/schema.sql) por si alguien la llama directo.

/* ---------- límites (los mismos de las reglas ck_*_largo, ck_*_tope y ck_*_rango de la base) ---------- */
export const MONTO_MAX = 99_999_999_999;
export const FECHA_MIN = '2000-01-01';
export const FECHA_MAX = '2100-12-31';
// tabla.columna -> largo máximo. tests/validar.test.mjs comprueba que coincida con supabase/schema.sql.
export const LARGOS_BD = {
  'config.iglesia': 120, 'config.url_publica': 200, 'fondos.nombre': 60, 'categorias.nombre': 80,
  'personas.nombre': 120, 'personas.email': 254, 'personas.telefono': 20, 'personas.cargo': 80, 'personas.consentimiento_medio': 120, 'consentimientos.version': 20,
  'personas.nombres': 60, 'personas.apellido_paterno': 40, 'personas.apellido_materno': 40, 'metas.nombre': 120, 'metas.notas': 500,
  'bienes.nombre': 120, 'bienes.ubicacion': 120, 'bienes.notas': 1000, 'bienes.baja_motivo': 500,
  'custodias.nombre': 80, 'custodias.notas': 500, 'acuerdos.numero': 40, 'acuerdos.materia': 500,
  'obligaciones.nombre': 120, 'obligaciones.acreedor': 120, 'obligaciones.documento': 120, 'obligaciones.notas': 1000, 'obligaciones.justificacion_acuerdo': 500,
  'anulaciones.motivo': 500, 'anulaciones.nota': 500, 'conteos.reunion': 80, 'conteos.observaciones': 500, 'recibos.glosa': 300,
  'movimientos.glosa': 300, 'movimientos.folio_original': 40, 'movimientos.nota_aprobacion': 500, 'movimientos.entrega_nota': 500,
  'movimientos.justificacion': 500, 'movimientos.conciliado_nota': 500, 'arqueos.nota': 500,
  'observaciones.referencia': 120, 'observaciones.texto': 2000, 'observacion_respuestas.texto': 2000,
  'cartola_lineas.descripcion': 500, 'cartola_lineas.documento': 120, 'cartola_lineas.nota': 500,
  'adjuntos.nombre': 255, 'adjuntos.numero': 60, 'adjuntos.emisor': 120, 'adjuntos.path': 400
};
// Largo máximo de cada campo de formulario: «formulario:campo» si difiere del valor general del campo.
export const LARGOS = {
  glosa: 300, motivo: 500, nota: 500, notas: 500, obs: 500, texto: 2000, materia: 500, numero: 40, ref: 120, justificacion: 500,
  nombre: 120, n: 120, cargo: 80, email: 254, e: 254, telefono: 20, rut: 12, consent_medio: 120, iglesia: 120, url: 200,
  acreedor: 120, documento: 120, doc_numero: 60, doc_emisor: 120, reunion: 80,
  nombres: 60, apellido_paterno: 40, apellido_materno: 40,
  'fondo:nombre': 60, 'categoria:nombre': 80, 'custodia:nombre': 80, 'oblig:notas': 1000, ubicacion: 120, 'bien:notas': 1000
};
export const largoDe = (formulario, campo) => LARGOS[`${formulario}:${campo}`] ?? LARGOS[campo] ?? null;

/* ---------- RUT (módulo 11, igual que validar_rut y normalizar_rut en la base) ---------- */
export const rutLimpiar = v => String(v ?? '').replace(/[^0-9kK]/g, '').toUpperCase();
export function rutDv(cuerpo) {
  let suma = 0, m = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) { suma += Number(cuerpo[i]) * m; m = m === 7 ? 2 : m + 1; }
  const r = 11 - (suma % 11);
  return r === 11 ? '0' : r === 10 ? 'K' : String(r);
}
export function rutValido(v) {
  const s = rutLimpiar(v); if (s.length < 2) return false;
  const cuerpo = s.slice(0, -1), dv = s.slice(-1);
  return /^\d+$/.test(cuerpo) && Number(cuerpo) > 0 && rutDv(cuerpo) === dv;
}
// 12345678-5: así lo guarda la base
export function rutNormalizar(v) { const s = rutLimpiar(v); return s.length < 2 ? '' : s.slice(0, -1).replace(/^0+/, '') + '-' + s.slice(-1); }
// 12.345.678-5: así se muestra
export function rutMostrar(v) {
  const n = rutNormalizar(v); if (!n) return '';
  const [c, dv] = n.split('-'); return c.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + dv;
}

/* ---------- nombres de personas (las mismas reglas de guardar_persona en la base) ---------- */
export const NOMBRES_MAX = 60;
export const APELLIDO_MAX = 40;
const NO_NOMBRE = /[0-9@<>{}\[\]\/\\|_=+*#$%^&()!?,;:"]/;
// Palabras que van en minúscula dentro de un nombre («Juan de Dios», «María de los Ángeles») y que se pegan al apellido que sigue.
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'das', 'do', 'dos', 'di', 'van', 'von', 'der']);
const PEGADAS = new Set([...PARTICULAS, 'san', 'santa'].filter(x => x !== 'y' && x !== 'e'));
export const limpiarEspacios = v => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
// Sin tildes ni mayúsculas: para buscar («maria» encuentra a «María») y para ordenar.
export const sinTildes = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// «JUAN PÉREZ» o «juan pérez» -> «Juan Pérez». Si ya viene con mayúsculas y minúsculas mezcladas (McDonald, DeSantis) se respeta.
export function nombrePropio(v) {
  const s = limpiarEspacios(v); if (!s) return '';
  if (s !== s.toLocaleLowerCase('es') && s !== s.toLocaleUpperCase('es')) return s;
  return s.toLocaleLowerCase('es').split(' ').map((w, i) => i > 0 && PARTICULAS.has(w) ? w
    : w.replace(/(^|[-'’])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('es'))).join(' ');
}
// Devuelve '' si está bien, o el mensaje que va junto al campo. No dice que un nombre esté «mal»: dice cómo escribirlo.
export function nombreRevisar(v, { que = 'los nombres', max = NOMBRES_MAX, obligatorio = true } = {}) {
  const s = limpiarEspacios(v), n = [...s].length;
  if (!s) return obligatorio ? `Escribe ${que}.` : '';
  if (NO_NOMBRE.test(s)) return `Escribe ${que} solo con letras. Se aceptan espacios, guiones, apóstrofes y puntos.`;
  if (n < 2) return `Escribe ${que} con al menos 2 letras.`;
  if (n > max) return `Puede tener como máximo ${max} caracteres (llevas ${n}).`;
  return '';
}
export const nombreUnir = (nombres, paterno, materno) => [nombres, paterno, materno].map(limpiarEspacios).filter(Boolean).join(' ');
// Propone cómo separar un nombre completo escrito en una sola casilla. Es una propuesta: quien edita la ficha la revisa.
// Con cuatro palabras o más, las dos últimas son los apellidos; con tres, una es el nombre y dos los apellidos.
export function nombreSeparar(completo) {
  const grupos = []; let pre = [];
  for (const w of limpiarEspacios(completo).split(' ').filter(Boolean)) {
    if (PEGADAS.has(w.toLocaleLowerCase('es'))) pre.push(w); else { grupos.push([...pre, w].join(' ')); pre = []; }
  }
  if (pre.length) grupos.push(pre.join(' '));
  if (grupos.length < 2) return { nombres: grupos.join(' '), paterno: '', materno: '' };
  if (grupos.length === 2) return { nombres: grupos[0], paterno: grupos[1], materno: '' };
  return { nombres: grupos.slice(0, -2).join(' '), paterno: grupos.at(-2), materno: grupos.at(-1) };
}
// Cómo se muestra una persona. Sirve con fichas nuevas (por partes) y con las anteriores (solo nombre completo).
export const nombrePila = p => (limpiarEspacios(p?.nombres) || limpiarEspacios(p?.nombre)).split(' ')[0] || '';
export const nombreCorto = p => p?.apellido_paterno ? `${nombrePila(p)} ${p.apellido_paterno}` : limpiarEspacios(p?.nombre);
export const nombreOrden = p => p?.apellido_paterno ? `${[p.apellido_paterno, p.apellido_materno].filter(Boolean).join(' ')}, ${p.nombres}` : limpiarEspacios(p?.nombre);

/* ---------- correo (igual que validar_email en la base) ---------- */
export const emailNormalizar = v => String(v ?? '').trim().toLowerCase();
export function emailValido(v) {
  const e = emailNormalizar(v);
  return e.length >= 6 && e.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) && !e.includes('..') && !e.startsWith('.') && !e.includes('.@');
}
// Dominios de correo de uso común en Chile. Los primeros se ofrecen para completar con un toque; todos sirven para completar
// por lo ya escrito («@l» -> live.com, live.cl) y para no proponer cambios sobre un dominio que sí existe.
const DOMINIOS_TOP = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com'];
const DOMINIOS = [...DOMINIOS_TOP, 'live.com', 'live.cl', 'hotmail.cl', 'hotmail.es', 'outlook.cl', 'outlook.es', 'yahoo.es', 'yahoo.cl',
  'msn.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'gmx.es', 'mail.com', 'email.com', 'ymail.com',
  'zoho.com', 'vtr.net', 'terra.cl', 'yahoo.com.ar', 'yahoo.com.mx', 'yahoo.co.uk', 'hotmail.com.ar', 'outlook.com.ar', 'live.com.ar',
  'live.com.mx', 'hotmail.co.uk', 'hotmail.fr', 'hotmail.it', 'googlemail.com', 'yandex.com', 'tutanota.com', 'duck.com', 'hey.com'];
// A dónde apunta una corrección: solo proveedores muy usados, para no «corregir» el dominio propio de una empresa o una iglesia.
const CORRIGE_A = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com', 'live.cl', 'hotmail.cl', 'hotmail.es', 'outlook.cl', 'outlook.es', 'yahoo.es'];
// Mientras se escribe: «juan» -> juan@gmail.com, juan@hotmail.com…; «juan@ho» -> juan@hotmail.com, juan@hotmail.cl… Hasta n propuestas.
export function emailCompletar(v, n = 5) {
  const s = String(v ?? '').trim().toLowerCase(), i = s.indexOf('@');
  const local = i < 0 ? s : s.slice(0, i), dom = i < 0 ? '' : s.slice(i + 1);
  if (!local || !/^[a-z0-9._%+-]+$/.test(local) || /[^a-z0-9.-]/.test(dom) || DOMINIOS.includes(dom)) return [];
  return (dom ? DOMINIOS.filter(d => d.startsWith(dom)) : DOMINIOS_TOP).slice(0, n).map(d => local + '@' + d);
}
// Cuántas letras hay que cambiar, agregar, quitar o intercambiar con la vecina para pasar de a a b.
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// Si el dominio parece el de un proveedor conocido con un error de tipeo («gmial.com», «hotmail.con», «gmail,com»),
// devuelve el correo corregido. Si no hay nada que proponer, devuelve ''. Es una sugerencia: nunca cambia el correo por su cuenta.
export function emailSugerir(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, ''), i = s.lastIndexOf('@');
  if (i < 1 || i === s.length - 1) return '';
  const local = s.slice(0, i), escrito = s.slice(i + 1);
  const dom = escrito.replace(/,/g, '.').replace(/\.{2,}/g, '.').replace(/^\.|\.$/g, '')
    .replace(/\.(con|cmo|ocm|vom|xom|comm|coom)$/, '.com').replace(/\.(cll|c1)$/, '.cl');
  if (!dom || DOMINIOS.includes(escrito)) return '';
  let mejor = dom !== escrito ? dom : '';
  if (!DOMINIOS.includes(dom)) {
    let min = 99, cual = '';
    for (const d of CORRIGE_A) { const k = distancia(dom, d); if (k < min) { min = k; cual = d; } }
    if (min <= (dom.length < 8 ? 1 : 2)) mejor = cual;
  }
  return mejor ? local + '@' + mejor : '';
}

/* ---------- teléfono (la base guarda el número completo: +56912345678; ver normalizar_telefono y validar_telefono) ---------- */
// País, código y cuántos dígitos tiene el número sin el código. Chile va primero; el resto, en orden alfabético.
export const PAISES = [
  { id: 'CL', nombre: 'Chile', codigo: '56', min: 9, max: 9, ejemplo: '9 1234 5678' },
  { id: 'AR', nombre: 'Argentina', codigo: '54', min: 10, max: 11, ejemplo: '9 11 2345 6789' },
  { id: 'BO', nombre: 'Bolivia', codigo: '591', min: 8, max: 8, ejemplo: '7123 4567' },
  { id: 'BR', nombre: 'Brasil', codigo: '55', min: 10, max: 11, ejemplo: '11 91234 5678' },
  { id: 'CO', nombre: 'Colombia', codigo: '57', min: 10, max: 10, ejemplo: '300 123 4567' },
  { id: 'CU', nombre: 'Cuba', codigo: '53', min: 8, max: 8, ejemplo: '5123 4567' },
  { id: 'EC', nombre: 'Ecuador', codigo: '593', min: 8, max: 9, ejemplo: '99 123 4567' },
  { id: 'ES', nombre: 'España', codigo: '34', min: 9, max: 9, ejemplo: '612 345 678' },
  { id: 'US', nombre: 'Estados Unidos y Canadá', codigo: '1', min: 10, max: 10, ejemplo: '415 555 0100' },
  { id: 'HT', nombre: 'Haití', codigo: '509', min: 8, max: 8, ejemplo: '3412 3456' },
  { id: 'MX', nombre: 'México', codigo: '52', min: 10, max: 11, ejemplo: '55 1234 5678' },
  { id: 'PY', nombre: 'Paraguay', codigo: '595', min: 8, max: 9, ejemplo: '981 123 456' },
  { id: 'PE', nombre: 'Perú', codigo: '51', min: 8, max: 9, ejemplo: '987 654 321' },
  { id: 'DO', nombre: 'República Dominicana', codigo: '1', min: 10, max: 10, ejemplo: '809 555 0100' },
  { id: 'UY', nombre: 'Uruguay', codigo: '598', min: 8, max: 8, ejemplo: '99 123 456' },
  { id: 'VE', nombre: 'Venezuela', codigo: '58', min: 10, max: 10, ejemplo: '412 123 4567' }
];
export const paisDe = id => PAISES.find(p => p.id === id) || null;
const GRUPOS_TEL = { AR: { 10: [2, 4, 4], 11: [1, 2, 4, 4] }, BO: { 8: [4, 4] }, BR: { 10: [2, 4, 4], 11: [2, 5, 4] }, CO: { 10: [3, 3, 4] }, CU: { 8: [4, 4] },
  EC: { 8: [1, 3, 4], 9: [2, 3, 4] }, ES: { 9: [3, 3, 3] }, US: { 10: [3, 3, 4] }, HT: { 8: [4, 4] }, MX: { 10: [2, 4, 4], 11: [1, 2, 4, 4] },
  PY: { 8: [2, 3, 3], 9: [3, 3, 3] }, PE: { 8: [1, 3, 4], 9: [3, 3, 3] }, DO: { 10: [3, 3, 4] }, UY: { 8: [2, 3, 3] }, VE: { 10: [3, 3, 4] } };
function agrupar(pais, d) {
  const g = pais === 'CL' ? (d.length === 9 ? (/^[29]/.test(d) ? [1, 4, 4] : [2, 3, 4]) : null) : GRUPOS_TEL[pais]?.[d.length];
  if (!g) return d.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');
  const out = []; let i = 0; for (const n of g) { out.push(d.slice(i, i + n)); i += n; } return out.join(' ');
}
export function telefonoNormalizar(v) {
  const t = String(v ?? '').trim(), d = t.replace(/\D/g, '');
  if (!d) return '';
  if (/^56[2-9]\d{8}$/.test(d)) return '+' + d;
  if (/^[2-9]\d{8}$/.test(d)) return '+56' + d;
  return (t.startsWith('+') ? '+' : '') + d;
}
export const telefonoValido = v => /^\+?\d{8,15}$/.test(telefonoNormalizar(v));
// +56912345678 -> { pais: 'CL', numero: '912345678' }. Con un código que no está en la lista, pais queda '' y numero lleva el número completo.
export function telefonoSeparar(v) {
  const t = telefonoNormalizar(v); if (!t) return { pais: 'CL', numero: '' };
  if (!t.startsWith('+')) return { pais: '', numero: t };
  const d = t.slice(1);
  if (d.startsWith('1')) return { pais: /^1(809|829|849)/.test(d) ? 'DO' : 'US', numero: d.slice(1) };
  const p = PAISES.filter(x => x.codigo !== '1').sort((a, b) => b.codigo.length - a.codigo.length).find(x => d.startsWith(x.codigo));
  return p ? { pais: p.id, numero: d.slice(p.codigo.length) } : { pais: '', numero: t };
}
// El país elegido y lo que la persona escribió -> número completo (+56912345678), o '' si no escribió nada.
// Tolera que escriba el código otra vez, el 0 de larga distancia o el número completo con su «+».
export function telefonoUnir(pais, numero) {
  const crudo = String(numero ?? '').trim(), p = paisDe(pais); let d = crudo.replace(/\D/g, '');
  if (!d) return '';
  if (crudo.startsWith('+') || !p) return '+' + d;
  if (crudo.startsWith('00')) return '+' + d.slice(2);
  d = d.replace(/^0+/, '');
  const sinCodigo = d.startsWith(p.codigo) ? d.slice(p.codigo.length) : '';
  if (d.length > p.max && sinCodigo.length >= p.min && sinCodigo.length <= p.max) d = sinCodigo.replace(/^0+/, '');
  return '+' + p.codigo + d;
}
// '' si está bien (o vacío), o el mensaje que va junto al campo.
export function telefonoRevisar(pais, numero) {
  const crudo = String(numero ?? '').trim(); if (!crudo) return '';
  if (/[^\d\s()+.\-]/.test(crudo)) return 'Escribe el teléfono solo con números.';
  const completo = 'Escribe el número completo con su código de país, por ejemplo +44 20 7946 0958.';
  if (!paisDe(pais) && !/^(\+|00)/.test(crudo)) return completo;      // «Otro país»: sin el código no se sabe de dónde es
  const t = telefonoUnir(pais, crudo), s = telefonoSeparar(t), p = paisDe(s.pais);
  if (!p) return /^\+\d{8,15}$/.test(t) ? '' : completo;
  const n = s.numero.length;
  if (n < p.min || n > p.max) return `En ${p.nombre} el teléfono tiene ${p.min === p.max ? p.min : `de ${p.min} a ${p.max}`} dígitos y escribiste ${n}. Ejemplo: ${p.ejemplo}.`;
  if (p.id === 'CL' && !/^[2-9]/.test(s.numero)) return 'En Chile el teléfono empieza con 9 si es celular, o con el código de la ciudad. Ejemplo: 9 1234 5678.';
  return '';
}
// +56912345678 -> «+56 9 1234 5678». Con { nacional: true }, sin el código: «9 1234 5678».
export function telefonoMostrar(v, { nacional = false } = {}) {
  const t = telefonoNormalizar(v), s = telefonoSeparar(t), p = paisDe(s.pais);
  if (!t || !p) return t;
  const n = agrupar(p.id, s.numero);
  return nacional ? n : `+${p.codigo} ${n}`;
}

/* ---------- montos en pesos ---------- */
const NF = new Intl.NumberFormat('es-CL');
export const montoFormatear = n => (n === '' || n == null || Number.isNaN(Number(n))) ? '' : NF.format(Math.round(Number(n)));
// Lee lo que la persona escribió. En Chile el punto separa miles; un monto con decimales no se acepta (antes se leía «1.500,50» como 150.050).
export function montoLeer(v, { permiteCero = false } = {}) {
  const s = String(v ?? '').replace(/[\s$]/g, '');
  if (!s) return { ok: false, vacio: true, error: 'Escribe el monto.' };
  if (/[^\d.,]/.test(s)) return { ok: false, error: 'Escribe el monto solo con números, sin letras ni signos.' };
  if (/[.,]\d{1,2}$/.test(s) || s.endsWith(',')) return { ok: false, error: 'El monto va en pesos, sin decimales.' };
  const valor = Number(s.replace(/[.,]/g, ''));
  if (!Number.isSafeInteger(valor)) return { ok: false, error: 'Escribe el monto solo con números.' };
  if (valor === 0 && !permiteCero) return { ok: false, error: 'El monto debe ser mayor que cero.' };
  if (valor > MONTO_MAX) return { ok: false, error: 'El monto es demasiado grande. Revisa los ceros.' };
  return { ok: true, valor };
}

const UNI = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
  'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DEC = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CEN = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
// 0 a 999. Con apócope, «uno» pasa a «un» (veintiún mil, treinta y un pesos).
function tresCifras(n, apocope) {
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100), r = n % 100, partes = [];
  if (c) partes.push(CEN[c]);
  if (r) {
    let t;
    if (r < 30) t = UNI[r];
    else { const u = r % 10; t = DEC[Math.floor(r / 10)] + (u ? ' y ' + UNI[u] : ''); }
    if (apocope) t = t.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
    partes.push(t);
  }
  return partes.join(' ');
}
function menosDeUnMillon(n, apocope) {
  const miles = Math.floor(n / 1000), resto = n % 1000, partes = [];
  if (miles === 1) partes.push('mil'); else if (miles) partes.push(tresCifras(miles, true) + ' mil');
  if (resto) partes.push(tresCifras(resto, apocope));
  return partes.join(' ');
}
// 120000 -> «ciento veinte mil pesos». Sirve para que quien registra confirme el monto antes de guardar.
export function montoEnPalabras(n) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n) || n < 0 || n > MONTO_MAX) return '';
  if (n === 0) return 'cero pesos';
  const millones = Math.floor(n / 1e6), resto = n % 1e6, partes = [];
  if (millones === 1) partes.push('un millón'); else if (millones) partes.push(menosDeUnMillon(millones, true) + ' millones');
  if (resto) partes.push(menosDeUnMillon(resto, true));
  return partes.join(' ') + (n === 1 ? ' peso' : resto === 0 ? ' de pesos' : ' pesos');
}

/* ---------- exportación ---------- */
// S18: una celda de texto que empieza con = + - @ o tabulador no se ejecuta como fórmula al abrir el CSV en una planilla.
export const celdaCsv = (x, sep = ';') => { const t = String(x ?? '').split(sep).join(',').replace(/[\r\n]+/g, ' '); return /^[=+\-@\t]/.test(t) ? "'" + t : t; };

/* ---------- fechas ---------- */
export const fechaValida = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !Number.isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s;
const dmy = s => String(s).slice(0, 10).split('-').reverse().join('-');
export function fechaRevisar(s, { min = FECHA_MIN, max = FECHA_MAX, noFutura = null } = {}) {
  if (!s) return 'Elige la fecha.';
  if (!fechaValida(s)) return 'La fecha no es válida.';
  if (noFutura && s > noFutura) return 'La fecha no puede ser futura.';
  if (s < min) return `La fecha no puede ser anterior al ${dmy(min)}. Revisa el año.`;
  if (s > max) return `La fecha no puede ser posterior al ${dmy(max)}. Revisa el año.`;
  return '';
}

/* ---------- contraseñas ---------- */
const COMUNES = ['1234567890', '0123456789', '12345678910', 'qwertyuiop', 'contraseña', 'contrasena', 'password', 'tesoreria', 'iglesia123', 'aaaaaaaaaa', '1111111111', 'abcdefghij', 'jesucristo', 'bendiciones'];
export function claveRevisar(clave, { email = '', minimo = 10 } = {}) {
  const c = String(clave ?? '');
  if (c.length < minimo) return `Usa al menos ${minimo} caracteres (llevas ${c.length}).`;
  if (c.length > 72) return 'Usa como máximo 72 caracteres.';
  const b = c.toLowerCase();
  if (/^(.)\1+$/.test(c) || COMUNES.some(x => b.includes(x))) return 'Esa contraseña es muy fácil de adivinar. Usa una frase de varias palabras.';
  const usuario = String(email).split('@')[0].toLowerCase();
  if (usuario.length >= 4 && b.includes(usuario)) return 'No uses tu correo dentro de la contraseña.';
  return '';
}

/* ---------- mensajes de los campos de un formulario ---------- */
// Recibe un campo (o un objeto con las mismas propiedades) y devuelve el mensaje en español, o '' si está bien.
// Así el texto no depende del idioma en que esté el navegador.
export function mensajeDeCampo(el) {
  const v = el.validity; if (!v || v.valid) return '';
  // Un aviso puesto por la propia app (por ejemplo, una fecha mal escrita en web/controles.js) dice más que «falta»: va primero.
  if (v.customError && el.validationMessage) return el.validationMessage;
  const tipo = (el.type || '').toLowerCase(), tag = (el.tagName || '').toUpperCase();
  if (v.valueMissing) {
    if (tipo === 'checkbox') return 'Marca esta casilla para continuar.';
    if (tipo === 'radio') return 'Elige una de las opciones.';
    if (tipo === 'file') return 'Adjunta un archivo.';
    if (tag === 'SELECT') return 'Elige una opción.';
    if (tipo === 'date' || tipo === 'month') return 'Elige la fecha.';
    return 'Completa este campo.';
  }
  if (v.badInput) return tipo === 'date' || tipo === 'month' ? 'Escribe una fecha válida.' : 'Escribe solo números.';
  if (v.typeMismatch) return tipo === 'email' ? 'Escribe un correo válido, como nombre@dominio.cl.' : tipo === 'url' ? 'Escribe una dirección que empiece con https://.' : 'El formato no es válido.';
  if (v.tooShort) return `Debe tener al menos ${el.minLength} caracteres (llevas ${String(el.value ?? '').length}).`;
  if (v.tooLong) return `Puede tener como máximo ${el.maxLength} caracteres.`;
  if (v.rangeUnderflow) return tipo === 'date' ? `La fecha no puede ser anterior al ${dmy(el.min)}.` : tipo === 'month' ? 'Ese mes es anterior al permitido.' : `El valor mínimo es ${el.min}.`;
  if (v.rangeOverflow) return tipo === 'date' ? `La fecha no puede ser posterior al ${dmy(el.max)}.` : tipo === 'month' ? 'Ese mes es posterior al permitido.' : `El valor máximo es ${el.max}.`;
  if (v.patternMismatch) return el.title || 'El formato no es válido.';
  if (v.stepMismatch) return 'El valor no es válido.';
  return el.validationMessage && pareceEspanol(el.validationMessage) ? el.validationMessage : 'Revisa este campo.';
}

/* ---------- errores del servidor en español ---------- */
// Mensaje escrito por la propia app para la persona (por ejemplo «El archivo supera 10 MB.»): se muestra tal cual.
export class Aviso extends Error { constructor(m) { super(m); this.name = 'Aviso'; } }
export const esErrorDeRed = e => /Failed to fetch|NetworkError|Load failed|network request failed|ERR_INTERNET|ERR_NETWORK|fetch failed/i.test(e?.message || String(e ?? ''));
export function pareceEspanol(m) {
  const s = String(m || '');
  if (/[áéíóúñ¿¡]/i.test(s)) return true;
  const hallados = new Set((s.toLowerCase().match(/\b(el|la|los|las|del|que|para|con|una|ya|debe|falta|solo|este|esta|está|puede|tiene|hay)\b/g) || []));
  return hallados.size >= 2;
}
const CAMPO = { glosa: 'la glosa', nombre: 'el nombre', motivo: 'el motivo', nota: 'la nota', notas: 'las notas', texto: 'el texto', materia: 'la materia', numero: 'el número',
  observaciones: 'las observaciones', reunion: 'la reunión', descripcion: 'la descripción', documento: 'el documento', acreedor: 'el acreedor', cargo: 'el cargo',
  justificacion: 'la justificación', email: 'el correo', telefono: 'el teléfono', iglesia: 'el nombre de la iglesia', url_publica: 'la dirección web de la app', referencia: 'la referencia',
  folio_original: 'el folio original', emisor: 'el emisor', consentimiento_medio: 'el medio del consentimiento', nota_aprobacion: 'la nota', entrega_nota: 'la nota', conciliado_nota: 'la nota',
  nombres: 'los nombres', apellido_paterno: 'el apellido paterno', apellido_materno: 'el apellido materno', justificacion_acuerdo: 'la justificación', ubicacion: 'la ubicación', baja_motivo: 'el motivo de la baja' };
function reglaCk(nombre) {
  const m = /^ck_(.+)_(largo|tope|rango)$/.exec(nombre || ''); if (!m) return null;
  const clave = Object.keys(LARGOS_BD).find(k => k.replace('.', '_') === m[1]);
  const col = clave ? clave.split('.')[1] : m[1].split('_').slice(1).join('_');
  if (m[2] === 'largo') return `Escribiste demasiado en ${CAMPO[col] || 'ese campo'}${clave ? ` (máximo ${LARGOS_BD[clave]} caracteres)` : ''}.`;
  if (m[2] === 'tope') return 'El monto es demasiado grande. Revisa los ceros.';
  return 'La fecha está fuera de rango. Revisa el año.';
}
const AUTH = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Tu correo aún no está confirmado. Pide al administrador que confirme tu usuario.',
  user_banned: 'Tu usuario está bloqueado. Habla con el administrador.',
  user_not_found: 'Correo o contraseña incorrectos.',
  weak_password: 'La contraseña es muy débil o aparece en filtraciones conocidas. Usa una frase larga que no uses en otro sitio.',
  same_password: 'La contraseña nueva debe ser distinta de la actual.',
  over_request_rate_limit: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
  over_email_send_rate_limit: 'Ya se envió un correo hace poco. Espera unos minutos antes de pedir otro.',
  email_exists: 'Ese correo ya tiene un usuario.', user_already_exists: 'Ese correo ya tiene un usuario.',
  signup_disabled: 'El registro de usuarios nuevos está desactivado. Pide tu usuario al administrador.',
  email_provider_disabled: 'El ingreso con correo está desactivado. Avisa al administrador.',
  email_address_invalid: 'Ese correo no es válido.', validation_failed: 'Hay un dato con formato incorrecto. Revisa lo que escribiste.',
  mfa_verification_failed: 'El código no es correcto. Escribe el que muestra ahora tu aplicación.',
  mfa_challenge_expired: 'El código venció. Escribe el que muestra ahora tu aplicación.',
  mfa_factor_name_conflict: 'Ya tienes un segundo factor en proceso. Vuelve a intentarlo.',
  too_many_enrolled_mfa_factors: 'Ya tienes el máximo de segundos factores. Pide al administrador que elimine uno.',
  insufficient_aal: 'Esta acción exige segundo factor. Actívalo en Mi cuenta y vuelve a entrar.',
  otp_expired: 'El enlace o el código venció. Pide uno nuevo.', email_address_not_authorized: 'El envío de correos aún no está configurado. Avisa al administrador.', flow_state_expired: 'El enlace venció. Pide uno nuevo.',
  reauthentication_needed: 'Por seguridad, cierra la sesión, vuelve a entrar y cambia la contraseña desde Mi cuenta.',
  session_expired: 'Tu sesión venció. Vuelve a entrar.', session_not_found: 'Tu sesión venció. Vuelve a entrar.',
  refresh_token_not_found: 'Tu sesión venció. Vuelve a entrar.', refresh_token_already_used: 'Tu sesión venció. Vuelve a entrar.', bad_jwt: 'Tu sesión venció. Vuelve a entrar.',
  captcha_failed: 'No se pudo verificar que eres una persona. Recarga la página e inténtalo de nuevo.',
  request_timeout: 'La operación tardó demasiado. Inténtalo de nuevo.', unexpected_failure: 'El servidor tuvo un problema. Inténtalo en un momento.'
};
const GENERICO = 'No se pudo completar la acción. Inténtalo de nuevo y, si se repite, avisa al administrador.';
// Convierte cualquier error (de la base, del ingreso, de los archivos o de la red) en un mensaje en español que diga qué hacer.
export function errorEnEspanol(e) {
  if (e == null) return GENERICO;
  const m = String(e.message ?? e), code = String(e.code ?? e.error_code ?? ''), status = Number(e.status ?? e.statusCode ?? 0);
  const todo = `${m} ${e.details ?? ''} ${e.hint ?? ''}`;
  if (e.name === 'Aviso') return m;
  if (esErrorDeRed(e)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'P0001') return m;                                    // regla de la tesorería: la base ya responde en español
  if (AUTH[code]) return AUTH[code];
  if (/^PGRST30[1-3]$/.test(code) || /JWT expired|invalid JWT|JWSError|Invalid Refresh Token|Refresh Token Not Found|session.*(expired|missing|not found)/i.test(m)) return AUTH.session_expired;
  if (/Invalid login credentials/i.test(m)) return AUTH.invalid_credentials;
  if (/Email not confirmed/i.test(m)) return AUTH.email_not_confirmed;
  if (/Password should be at least (\d+)/i.test(m)) return `La contraseña debe tener al menos ${/at least (\d+)/i.exec(m)[1]} caracteres.`;
  if (/password.*(pwned|leaked|compromised|weak|known to be)/i.test(m)) return AUTH.weak_password;
  if (/New password should be different/i.test(m)) return AUTH.same_password;
  if (/requires reauthentication|needs to reauthenticate/i.test(m)) return AUTH.reauthentication_needed;
  if (/User already registered/i.test(m)) return AUTH.user_already_exists;
  if (/rate limit|too many requests/i.test(m) || status === 429) return AUTH.over_request_rate_limit;
  if (/Invalid TOTP code|invalid.*(otp|code)/i.test(m)) return AUTH.mfa_verification_failed;
  if (code === '23505' || /duplicate key value/i.test(m)) {
    if (/email/i.test(todo)) return 'Ese correo ya está registrado.';
    if (/rut/i.test(todo)) return 'Ese RUT ya está registrado.';
    if (/un_registro_por_culto/i.test(todo)) return 'Ya hay un conteo registrado para esa reunión en esa fecha.';
    if (/cliente_id/i.test(todo)) return 'Este registro ya se había enviado. Recarga para verlo.';
    if (/nombre/i.test(todo)) return 'Ya existe un registro con ese nombre.';
    if (/user_id/i.test(todo)) return 'Ese usuario ya está vinculado a otra persona.';
    if (/uq_metas_obligacion_activa/i.test(todo)) return 'Esa deuda ya tiene una meta activa. Edítala en vez de crear otra.';
    return 'Ya existe un registro con esos datos.';
  }
  if (code === '23514' || /violates check constraint/i.test(m)) {
    const nombre = (/constraint "([^"]+)"/.exec(m) || [])[1] || '';
    return reglaCk(nombre) || (/rut/i.test(nombre) ? 'El RUT no es válido.' : /email/i.test(nombre) ? 'El correo no es válido.'
      : /ck_personas_partes/.test(nombre) ? 'Los nombres y apellidos no calzan con el nombre completo. Revisa la ficha y guárdala de nuevo.'
      : /ck_metas_/.test(nombre) ? 'A la meta le falta un dato o tiene uno que no corresponde. Revisa el formulario.'
      : /monto|cuota|efectivo|transferencias|capital|contado/i.test(nombre) ? 'El monto no es válido. Debe ser un número mayor que cero.'
      : 'Hay un dato que no cumple las reglas de la tesorería. Revisa lo que escribiste.');
  }
  if (code === '23503') return 'El registro hace referencia a un dato que ya no está disponible. Recarga e inténtalo de nuevo.';
  if (code === '23502') return 'Falta un dato obligatorio.';
  if (['22P02', '22007', '22008', '22023'].includes(code)) return 'Hay un dato con formato incorrecto. Revisa las fechas y los números.';
  if (code === '22003') return 'El número es demasiado grande.';
  if (code === '22001') return 'Uno de los textos es demasiado largo.';
  if (code === '42501' || /row-level security|permission denied/i.test(m) || status === 403) return 'No tienes permiso para hacer esto.';
  if (code === '57014' || /statement timeout|canceling statement/i.test(m) || status === 408 || status === 504) return 'La operación tardó demasiado. Inténtalo de nuevo.';
  if (code === '40001' || code === '40P01') return 'Otra persona estaba cambiando lo mismo. Inténtalo de nuevo.';
  if (code === 'PGRST202' || code === '42883' || /Could not find the function/i.test(m)) return 'La app y la base de datos no están en la misma versión. Avisa al administrador.';
  if (code === 'PGRST116') return 'No se encontró el registro.';
  if (/already exists/i.test(m) && /resource|object|file/i.test(m)) return 'Ese archivo ya se había subido.';
  if (/mime type|not supported/i.test(m)) return 'Tipo de archivo no permitido. Solo fotos (JPG, PNG, WEBP) o PDF.';
  if (/too large|exceeded the maximum|payload/i.test(m) || status === 413) return 'El archivo supera el tamaño permitido (10 MB).';
  if (status === 401) return AUTH.session_expired;
  if (/^(08|53|57P)/.test(code) || status >= 500) return 'El servidor está ocupado o tuvo un problema. Inténtalo en un momento.';
  const esProgramacion = typeof TypeError !== 'undefined' && (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError || e instanceof SyntaxError);
  if (!esProgramacion && !code && pareceEspanol(m)) return m;       // mensaje escrito por la propia app
  return GENERICO;
}

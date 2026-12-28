// Cartola: leer el archivo del banco o de Mercado Pago y proponer de quién es cada abono y a qué corresponde.
// Solo lógica, sin tocar la página: tests/cartola.test.mjs la prueba con archivos de la misma forma que los reales (nombres ficticios).
// Nada de esto registra dinero: son sugerencias que el tesorero confirma.
import { Aviso, limpiarEspacios, nombreSeparar, sinTildes } from './validar.js';

// Regla que se le pide a quien transfiere (Mercado Pago no muestra el mensaje de la transferencia): a lo que es para el templo
// se le suma $1, así que el monto termina en 1. Si la iglesia acuerda otra terminación, se cambia solo aquí.
export const TERMINACION_TEMPLO = 1;
export const terminaEnTemplo = monto => Math.trunc(+monto) > 0 && Math.trunc(+monto) % 10 === TERMINACION_TEMPLO;

const dos = n => String(n).padStart(2, '0');
export const parseMonto = v => {
  if (typeof v === 'number') return Math.round(v);
  let s = String(v ?? '').trim(); if (!s) return 0;
  const neg = /^-|\(.*\)|-$/.test(s); s = s.replace(/[^\d,.]/g, '');
  s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/[.,]/g, '');
  const n = Math.round(parseFloat(s) || 0); return neg ? -n : n;
};
export const parseFecha = v => {
  if (v instanceof Date) return v.getFullYear() + '-' + dos(v.getMonth() + 1) + '-' + dos(v.getDate());
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + dos(d.getUTCMonth() + 1) + '-' + dos(d.getUTCDate()); }
  const s = String(v ?? '').trim(); let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + dos(m[2]) + '-' + dos(m[1]); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null;
};

/* ---------- lectura ---------- */
// El estado de cuenta de Mercado Pago trae los títulos en inglés: arriba un resumen (saldo inicial y final) y abajo los movimientos.
const claveMP = c => String(c ?? '').trim().toUpperCase();
const filaMP = rows => rows.findIndex(r => { const h = r.map(claveMP); return h.includes('RELEASE_DATE') && h.includes('TRANSACTION_NET_AMOUNT'); });
export const esMercadoPago = rows => filaMP(rows) >= 0;
const SEPARA = ' · ';
const COMISION = 'Comisión de Mercado Pago';

function lineasMercadoPago(rows) {
  const hi = filaMP(rows), h = rows[hi].map(claveMP), v = (r, k) => { const i = h.indexOf(k); return i < 0 ? '' : r[i]; };
  const out = []; let suma = 0;
  for (const r of rows.slice(hi + 1)) {
    const fecha = parseFecha(v(r, 'RELEASE_DATE')); if (!fecha) continue;
    // Lo que no es un abono sale de la cuenta, venga o no con el signo menos.
    const bruto = Math.abs(parseMonto(v(r, 'TRANSACTION_NET_AMOUNT'))), neto = /^abono$/i.test(limpiarEspacios(v(r, 'MOVEMENT_TYPE'))) ? bruto : -bruto;
    const moneda = claveMP(v(r, 'CURRENCY_DESCRIPTION'));
    if (moneda && moneda !== 'CLP') throw new Aviso('El archivo trae movimientos en otra moneda. Solo se importan movimientos en pesos chilenos.');
    const comision = Math.abs(parseMonto(v(r, 'MP_PROCESSING_FEE'))), documento = String(v(r, 'TRANSACTION_ID') ?? '').trim();
    const que = limpiarEspacios(v(r, 'TRANSACTION_TYPE')) || (neto > 0 ? 'Abono' : 'Cargo'), quien = limpiarEspacios(v(r, 'STORE_NAME'));
    suma += neto;
    // Con comisión, el recibo va por lo que la persona pagó y la comisión queda en su propia línea.
    if (neto + comision) out.push({ fecha, monto: neto + comision, descripcion: que + (quien ? SEPARA + quien : ''), documento, saldo: null, n: 1 });
    if (comision) out.push({ fecha, monto: -comision, descripcion: COMISION, documento, saldo: null, n: 1 });
  }
  // El resumen de arriba dice cuánto cambió el saldo: si los movimientos leídos no dan lo mismo, algo se leyó mal y no se importa nada.
  const ri = rows.slice(0, hi).findIndex(r => { const k = r.map(claveMP); return k.includes('INITIAL_BALANCE') && k.includes('FINAL_BALANCE'); });
  if (ri >= 0 && rows[ri + 1]) {
    const k = rows[ri].map(claveMP), cambio = parseMonto(rows[ri + 1][k.indexOf('FINAL_BALANCE')]) - parseMonto(rows[ri + 1][k.indexOf('INITIAL_BALANCE')]);
    if (cambio !== suma) throw new Aviso('El archivo no cuadra: sus movimientos no dan la diferencia entre el saldo inicial y el final. No se importó nada. Descárgalo otra vez de Mercado Pago; si vuelve a pasar, avisa al administrador.');
  }
  return out;
}

export function lineasCartola(rows) {
  if (esMercadoPago(rows)) return lineasMercadoPago(rows);
  let hi = rows.findIndex(r => r.some(c => /fecha/i.test(String(c))) && r.some(c => /saldo|monto|cargo|abono|glosa|descrip/i.test(String(c)))); if (hi < 0) hi = 0;
  const head = (rows[hi] || []).map(c => String(c).trim().toLowerCase()), col = re => head.findIndex(h => re.test(h));
  const iF = col(/fecha/), iD = col(/descrip|glosa|detalle|concepto|movimiento/), iN = col(/docum|n[°º]|operaci|serie/), iC = col(/cargo|giro|d[ée]bito|egreso/), iA = col(/abono|dep[óo]sito|cr[ée]dito|ingreso/), iM = col(/^monto|importe/), iS = col(/saldo/);
  const out = [], seen = {};
  for (const r of rows.slice(hi + 1)) {
    const fecha = parseFecha(r[iF]); if (!fecha) continue;
    const monto = iM >= 0 ? parseMonto(r[iM]) : parseMonto(r[iA]) - Math.abs(parseMonto(r[iC])); if (!monto) continue;
    const descripcion = String(r[iD] ?? '').trim(), documento = iN >= 0 ? String(r[iN] ?? '').trim() : '', k = [fecha, monto, descripcion, documento].join('|');
    seen[k] = (seen[k] || 0) + 1; out.push({ fecha, monto, descripcion, documento, saldo: iS >= 0 ? parseMonto(r[iS]) : null, n: seen[k] });
  }
  return out;
}

/* ---------- de quién es ---------- */
// Lo que dice el banco sobre quien transfirió, sin el tipo de operación: «Transferencia recibida · SOTO ROJAS ANA» → «SOTO ROJAS ANA».
export const quienDice = descripcion => { const s = limpiarEspacios(descripcion), i = s.indexOf(SEPARA); return i < 0 ? s : s.slice(i + SEPARA.length); };
const UNEN = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);
const palabras = s => sinTildes(s).split(/[^a-zñ]+/).filter(w => w.length > 1 && !UNEN.has(w));

// Qué tan bien calza una persona con lo que dice el banco. «completo»: están un nombre y todos sus apellidos.
// «parecido»: están un nombre y el primer apellido, pero falta el segundo; puede ser otra persona de la misma familia.
export function calzaNombre(persona, descripcion) {
  const dice = new Set(palabras(quienDice(descripcion))); if (dice.size < 2) return null;
  const x = persona.apellido_paterno ? { nombres: persona.nombres, paterno: persona.apellido_paterno, materno: persona.apellido_materno } : nombreSeparar(persona.nombre);
  const nombres = palabras(x.nombres), paterno = palabras(x.paterno), materno = palabras(x.materno), estan = l => l.length > 0 && l.every(w => dice.has(w));
  if (!estan(paterno) || !nombres.some(w => dice.has(w))) return null;
  return !materno.length || estan(materno) ? { como: 'completo', n: nombres.filter(w => dice.has(w)).length + (materno.length ? 1 : 0) } : { como: 'parecido', n: nombres.filter(w => dice.has(w)).length };
}

// Personas posibles, la más probable primero. antes(nombre del banco) → ids de las personas a quienes ya se les registró un abono con ese mismo
// nombre, de la más reciente a la más antigua: así se reconoce a quien paga por otra persona.
export function quienPuedeSer(descripcion, personas, antes = () => []) {
  const activas = personas.filter(p => p.activo !== false && !p.anonimizado && p.tipo !== 'entidad'), out = [];
  for (const id of antes(quienDice(descripcion))) { const p = activas.find(x => x.id === id); if (p && !out.some(o => o.persona === p)) out.push({ persona: p, como: 'antes' }); }
  const RANGO = { completo: 1, parecido: 0 };
  const porNombre = activas.map(p => ({ persona: p, c: calzaNombre(p, descripcion) })).filter(x => x.c).sort((a, b) => RANGO[b.c.como] - RANGO[a.c.como] || b.c.n - a.c.n);
  // Si alguien calza completo, los que solo se parecen sobran.
  const hayCompleto = porNombre.some(x => x.c.como === 'completo');
  for (const { persona, c } of porNombre) if ((!hayCompleto || c.como === 'completo') && !out.some(o => o.persona === persona)) out.push({ persona, como: c.como });
  return out.slice(0, 3);
}

/* ---------- para qué es ---------- */
// destino: 'cuota' (tiene compromiso), 'aporte' (es para el templo y no tiene compromiso), 'ofrenda' o 'duda'
// (el monto es el de su cuota, pero no termina en 1: hay que preguntar).
export function paraQueEs(monto, compromiso = null) {
  if (terminaEnTemplo(monto)) return compromiso ? 'cuota' : 'aporte';
  return compromiso && +monto % +compromiso.cuota === 0 ? 'duda' : 'ofrenda';
}

// El mes que corresponde pagar: el más antiguo sin cubrir desde que parte el compromiso (o el registro oficial, lo que sea más reciente).
// Si ya está todo pagado hasta el mes del abono, el que sigue: es un pago por adelantado.
export function mesPorPagar(compromiso, recibos, fecha, inicioOficial = null) {
  const mes = String(fecha).slice(0, 7); if (!compromiso || compromiso.periodicidad !== 'mensual') return mes;
  const pagado = {};
  for (const r of recibos) if (r.compromiso_id === compromiso.id && r.estado === 'vigente' && r.clase === 'cuota') pagado[r.periodo_cuota] = (pagado[r.periodo_cuota] || 0) + +r.monto;
  const sig = m => { let [a, n] = m.split('-').map(Number); if (++n > 12) { n = 1; a++; } return `${a}-${dos(n)}`; };
  let m = [String(compromiso.inicio).slice(0, 7), String(inicioOficial || '').slice(0, 7)].sort().at(-1); if (!/^\d{4}-\d{2}$/.test(m) || m > mes) m = mes;
  const fin = compromiso.fin ? String(compromiso.fin).slice(0, 7) : null;
  for (let i = 0; i < 600; i++) { if ((pagado[m] || 0) < +compromiso.cuota) return m; const s = sig(m); if (fin && s > fin) return m; m = s; }
  return mes;
}

// Datos extremos para mirar las pantallas como lo haría alguien que prueba los límites:
// cada texto libre al largo máximo que acepta la base (LARGOS_BD de web/validar.js), con una palabra larga sin espacios;
// cada monto en el máximo (MONTO_MAX); el libro con cerca de mil movimientos; y cada lista que crece con el uso (recibos, conteos,
// personas, cuotas, bitácora…) con cientos de filas, para comprobar que ninguna pantalla se alarga sin fin.
// Lo que no es texto libre ni monto (fechas, estados, identificadores, porcentajes) queda como está.
import { LARGOS_BD, MONTO_MAX } from '../../web/validar.js';

const NOMBRE = 'Maximiliano-Sebastián Wolfeschlegelsteinhausenbergerdorff de los Ángeles Covarrubias-Echeñique O’Higgins Fernández de la Fuente y Larraín ';
const TEXTO = 'Transferencia-electrónica-BancoEstado-referencia-000123456789012345678901234567890 por la compra de materiales para reparar el techo del templo, según el acuerdo del directorio y la cotización adjunta, con la boleta entregada el mismo día. ';
// Una vista o una función entrega el dato con otro nombre: a qué columna de la base corresponde
const VISTA = { v_movimientos: 'movimientos', v_cuotas: 'cuotas_obligacion' };
const COLUMNA = { nombre: 'personas.nombre', persona: 'personas.nombre', fondo: 'fondos.nombre', custodia: 'custodias.nombre', categoria: 'categorias.nombre', concepto: 'categorias.nombre',
  obligacion: 'obligaciones.nombre', acreedor: 'obligaciones.acreedor', iglesia: 'config.iglesia', glosa: 'movimientos.glosa', reunion: 'conteos.reunion', notas: 'metas.notas',
  motivo: 'anulaciones.motivo', nota: 'anulaciones.nota', texto: 'observaciones.texto', materia: 'acuerdos.materia', emisor: 'adjuntos.emisor', justificacion: 'movimientos.justificacion' };
const SON_NOMBRES = new Set(['nombre', 'persona', 'fondo', 'custodia', 'categoria', 'concepto', 'obligacion', 'acreedor', 'iglesia', 'reunion', 'emisor', 'cargo']);
const NO_TOCAR = new Set(['email', 'telefono', 'path', 'url_publica', 'nombres', 'apellido_paterno', 'apellido_materno']);
const MONTO = /^(monto|monto_meta|efectivo|transferencias|cuota|pagado|pagado_en_dinero|capital|interes|contado|saldo|saldo_calculado|diferencia|total|final|inicial|entradas|salidas|avance|falta|en_tramite|valor)$/;
const alargar = (v, n, relleno) => (v + ' ' + relleno.repeat(Math.ceil(n / relleno.length) + 1)).slice(0, n).trimEnd();

function recorrer(v, tabla) {
  if (Array.isArray(v)) return v.map(x => recorrer(x, tabla));
  if (!v || typeof v !== 'object') return v;
  const r = {};
  for (const [k, x] of Object.entries(v)) {
    const n = LARGOS_BD[`${VISTA[tabla] || tabla}.${k}`] ?? LARGOS_BD[COLUMNA[k]];
    if (typeof x === 'string' && x && n && !NO_TOCAR.has(k)) r[k] = alargar(x, n, SON_NOMBRES.has(k) ? NOMBRE : TEXTO);
    else if (typeof x === 'number' && x !== 0 && MONTO.test(k)) r[k] = Math.sign(x) * MONTO_MAX;
    else r[k] = recorrer(x, tabla);
  }
  return r;
}

// Cuántas filas deja cada lista que crece con el uso. Son muchas más de las que caben en una página: si una lista no está paginada, su pantalla se dispara.
const CRECEN = { conteos: 300, recibos: 300, personas: 300, arqueos: 120, acuerdos: 120, observaciones: 120, anulaciones: 120, cartola_lineas: 300, v_cuotas: 240, cierres: 60, compromisos: 120, bitacora: 600, obligaciones: 30, bienes: 300 };
const otroId = (id, i) => typeof id === 'number' ? id + i * 100000 : `${String(i).padStart(8, '0')}${String(id).slice(8)}`;
const mesAtras = (p, n) => { const d = new Date(Date.UTC(+p.slice(0, 4), +p.slice(5, 7) - 1 - n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
// Lo que cada copia debe cambiar además del identificador, para seguir siendo un dato posible.
const COPIA = {
  personas: (x, i, n) => ({ ...x, id: otroId(x.id, i), user_id: null, roles: [], email: null, nombre: `${n} ${x.nombre}`.slice(0, LARGOS_BD['personas.nombre']) }),   // una sola persona es quien mira; el número adelante, para que no se corte
  v_cuotas: (x, i, n) => ({ ...x, id: otroId(x.id, i), numero: n + 1 }),                                                  // la misma deuda con cientos de cuotas
  cierres: (x, i, n) => ({ ...x, id: otroId(x.id, i), periodo: mesAtras(x.periodo, n + 1) }),                             // un mes cerrado por fila, hacia atrás
  bitacora: (x, i) => ({ ...x, id: +x.id + i * 100000 }),
  obligaciones: (x, i, n) => ({ ...x, id: otroId(x.id, i), nombre: `${n} ${x.nombre}`.slice(0, LARGOS_BD['obligaciones.nombre']) })
};

// textos: false deja los textos y los montos como vienen y solo multiplica las filas («muchos datos»): sirve para medir el largo de las pantallas
// con registros como los de verdad. Con textos al máximo cada fila ocupa mucho más y esa medida no dice nada.
export function extremar(fx, filas = 1000, { textos = true } = {}) {
  const tables = {};
  // la versión del aviso de datos es un código del sistema, no un texto que escribe una persona: se deja como viene
  for (const [t, v] of Object.entries(fx.tables || {})) tables[t] = textos && t !== 'consentimientos' ? recorrer(v, t) : v;
  const rpcs = textos ? recorrer(fx.rpcs || {}) : fx.rpcs || {};
  // Un libro largo: se repiten los movimientos, cada copia con su propio identificador y folio
  const m = tables.v_movimientos || [];
  if (m.length) { const l = []; for (let i = 0; l.length < filas; i++) for (const x of m) { if (l.length >= filas) break; l.push(i ? { ...x, id: `${String(i).padStart(8, '0')}${String(x.id).slice(8)}`, folio: (+x.folio || 0) + i * 1000 } : x); } tables.v_movimientos = l; }
  // Las demás listas que crecen: se repiten sus filas, cada copia con su propio identificador (y folio, número o mes, según la lista).
  for (const [t, cuantas] of Object.entries(CRECEN)) {
    const base = tables[t] || []; if (!base.length || cuantas <= base.length) continue;
    const l = [];
    for (let i = 0; l.length < cuantas; i++) for (const x of base) { if (l.length >= cuantas) break; l.push(i ? COPIA[t]?.(x, i, l.length) ?? { ...x, id: otroId(x.id, i), ...(x.folio != null ? { folio: (+x.folio || 0) + i * 1000 } : {}) } : x); }
    tables[t] = l;
  }
  return { ...fx, tables, rpcs };
}

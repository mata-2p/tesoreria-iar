// Datos extremos para mirar las pantallas como lo haría alguien que prueba los límites:
// cada texto libre al largo máximo que acepta la base (LARGOS_BD de web/validar.js), con una palabra larga sin espacios;
// cada monto en el máximo (MONTO_MAX); y el libro con cerca de mil movimientos.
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
const MONTO = /^(monto|monto_meta|efectivo|transferencias|cuota|pagado|pagado_en_dinero|capital|interes|contado|saldo|saldo_calculado|diferencia|total|final|inicial|entradas|salidas|avance|falta|en_tramite)$/;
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

export function extremar(fx, filas = 1000) {
  const tables = {};
  for (const [t, v] of Object.entries(fx.tables || {})) tables[t] = recorrer(v, t);
  const rpcs = recorrer(fx.rpcs || {});
  // Un libro largo: se repiten los movimientos, cada copia con su propio identificador y folio
  const m = tables.v_movimientos || [];
  if (m.length) { const l = []; for (let i = 0; l.length < filas; i++) for (const x of m) { if (l.length >= filas) break; l.push(i ? { ...x, id: `${String(i).padStart(8, '0')}${String(x.id).slice(8)}`, folio: (+x.folio || 0) + i * 1000 } : x); } tables.v_movimientos = l; }
  return { ...fx, tables, rpcs };
}

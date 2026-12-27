// Tesorería IAR · app web (HTML + JS sin compilar). Toda escritura pasa por funciones de la base (RPC).
// Lógica de negocio y controles: supabase/schema.sql. Este archivo solo muestra datos y llama esas funciones.
// S14: las librerías se sirven desde el propio sitio (web/vendor), con la huella publicada por npm verificada al copiarlas
const { createClient } = window.supabase;
import * as CFG from './config.js';
import { Aviso, celdaCsv, errorEnEspanol, esErrorDeRed, mensajeDeCampo, montoLeer, montoFormatear, montoEnPalabras, rutValido, rutMostrar, emailValido, emailNormalizar, emailCompletar, emailSugerir,
  telefonoMostrar, telefonoSeparar, telefonoUnir, telefonoRevisar, PAISES, paisDe, nombrePropio, nombreRevisar, nombreUnir, nombreSeparar, nombrePila, nombreOrden, sinTildes, NOMBRES_MAX, APELLIDO_MAX,
  claveRevisar, largoDe, FECHA_MIN, FECHA_MAX } from './validar.js';
import { ORDEN_ROLES, ROLES_GUIA, GLOSARIO, GUIA_VISTA, RECORRIDO_INICIO, VISTA_PARA, VISTA_BOTON, proceso, rolesDeGuia, procesosDe, puedeHacer, AVISO_DATOS } from './guia.js';
import { iniciarRecorrido, cerrarRecorrido, recorridoActivo } from './recorrido.js';
import { ico } from './iconos.js';
import { iniciarControles } from './controles.js';
import { unirComprobantes, planDeSubida, leerIndiceTalonarios, comprimir } from './comprobantes.js';
import { lineasCartola, parseMonto, parseFecha, quienDice, quienPuedeSer, paraQueEs, mesPorPagar } from './cartola.js';
import { coincide, porPagina, cabenEnUna, pagina, paginaDe, filtrar, mesesDe, mesesEntre, rangoMes, horaChile, direccionPrincipal, destinoTraslado } from './listas.js';
const { SUPABASE_URL, SUPABASE_ANON_KEY } = CFG;
// Opcionales en config.js: minutos sin uso antes de cerrar la sesión y dirección del sitio de la iglesia (enlace «Sitio de la iglesia»).
const INACTIVIDAD_MIN = Number(CFG.INACTIVIDAD_MIN) > 0 ? Number(CFG.INACTIVIDAD_MIN) : 30;
const PORTAL_URL = /^https:\/\//.test(CFG.PORTAL_URL || '') ? CFG.PORTAL_URL : '';
const IGLESIA = String(CFG.IGLESIA || '').slice(0, 120);
// Dirección principal (opcional, la fija quien publica): los enlaces que se comparten la usan, y quien abra la app en otra dirección pasa a ella.
const PRINCIPAL = direccionPrincipal(CFG.DIRECCION_PRINCIPAL);
const ESQUEMA_MINIMO = 20261227;   // versión de supabase/schema.sql que esta app necesita (función version_esquema)

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Lo que todavía se está trayendo se anuncia con un círculo que gira y una frase, no con un texto suelto que parece detenido.
const cargandoHtml = (texto = 'Cargando…', clase = '') => `<p class="cargando ${clase}" role="status"><span class="giro" aria-hidden="true"></span><span>${esc(texto)}</span></p>`;
const NF = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const clp = n => NF.format(Math.round(+n || 0));
const sclp = n => (+n < 0 ? '−' : '') + NF.format(Math.abs(Math.round(+n || 0)));
const num = v => { const x = parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10); return isNaN(x) ? 0 : x; };
const pad = n => String(n).padStart(2, '0');
const hoyCL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
const hoy = hoyCL;
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const fdate = s => { if (!s) return ''; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : s; };
const fts = t => t ? new Date(t).toLocaleString('es-CL', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }) : '';
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmes = p => MES[+p.slice(5, 7) - 1] + ' ' + p.slice(0, 4);
const sumaMes = (p, n) => { const d = new Date(+p.slice(0, 4), +p.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const mesAnt = p => sumaMes(p, -1);
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const fol = (pre, n) => n == null ? '' : pre + '-' + String(n).padStart(5, '0');

const ROLES = { admin: 'Administrador técnico', tesorero: 'Tesorero', contador: 'Contador de ofrenda', receptor: 'Receptor de aportes', secretario: 'Secretario', aprobador: 'Aprobador (directorio)', revisor: 'Comisión revisora', aportante: 'Aportante' };
const TIPOS = { ingreso: 'Ingreso', egreso: 'Egreso', traspaso: 'Traspaso', ajuste: 'Ajuste' };
const MEDIOS = { efectivo: 'Efectivo', transferencia: 'Transferencia', deposito: 'Depósito', cheque: 'Cheque', otro: 'Otro' };
const REUNIONES = ['Culto de domingo', 'Culto de domingo (tarde)', 'Culto de oración', 'Escuela dominical', 'Culto de jóvenes', 'Reunión especial'];
const DESTINOS = { general: 'Fondo general', pastoral: 'Ofrenda pastoral (primer domingo)', amor: 'Ofrenda de amor' };
const TIPODOC = { boleta: 'Boleta', factura: 'Factura', recibo: 'Recibo', comprobante_transferencia: 'Comprobante de transferencia', acta: 'Acta', firma: 'Firma en pantalla', recibo_firmado: 'Recibo firmado', certificado: 'Certificado', cartola: 'Cartola', foto: 'Foto', otro: 'Otro' };
const CUSTODIA_T = { caja: 'Caja (efectivo)', cuenta_personal: 'Cuenta personal', cuenta_iglesia: 'Cuenta de la iglesia' };
const PERIODIC = { mensual: 'Mensual', quincenal: 'Quincenal', semanal: 'Semanal', anual: 'Anual', unica: 'Una vez' };
const PEND = { sin_respaldo: 'Sin comprobante', sin_aprobacion: 'Sin aprobación', sin_confirmacion: 'Entrega sin confirmar', conteo_abierto: 'Conteo sin cerrar', anulacion_pendiente: 'Anulación por resolver', deuda_sin_acuerdo: 'Deuda sin acuerdo de asamblea', arqueo_sin_segunda_firma: 'Arqueo sin segunda firma' };
const EST = { vigente: ['Vigente', 't-ok'], por_aprobar: ['Por aprobar', 't-pe'], rechazado: ['Rechazado', 't-gr'], anulado: ['Anulado', 't-gr'], por_confirmar: ['Por confirmar', 't-pe'], confirmado: ['Confirmado', 't-pe'], recibido: ['Recibido', 't-ok'], solicitada: ['Solicitada', 't-pe'], aprobada: ['Aprobada', 't-ok'], rechazada: ['Rechazada', 't-gr'], pendiente: ['Pendiente', 't-pe'], aclarada: ['Aclarada', 't-ok'], por_ajustar: ['Por ajustar', 't-pe'], preparado: ['Preparado', 't-pe'], cerrado: ['Cerrado', 't-ok'], confirmada: ['Confirmada', 't-ok'] };
const tag = (t, c = '') => `<span class="tag ${c}">${esc(t)}</span>`;
const est = e => tag(...(EST[e] || [e, 't-gr']));
const opts = (o, sel, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : '') + (Array.isArray(o) ? o.map(x => Array.isArray(x) ? x : [x, x]) : Object.entries(o)).map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('');
// tabla que en el teléfono se apila con la etiqueta de cada columna
// El botón envuelve solo la primera línea de la celda (un botón no puede contener bloques como <div>).
const filaBtn = (ab, c) => { const i = c.search(/<div|<p[\s>]|<ul/); return `<button type="button" class="fila" data-a="${ab[1]}" data-id="${ab[2]}">${i < 0 ? c : c.slice(0, i)}</button>${i < 0 ? '' : c.slice(i)}`; };
// D12: la primera celda de una fila que abre un detalle es un botón, para llegar con el teclado; un encabezado sin texto se anuncia como «Acciones»
const tbl = (heads, rows, empty = 'Sin registros.') => rows.length ? `<div class="scroll"><table class="stack"><thead><tr>${heads.map(h => `<th scope="col" class="${h.startsWith('$') ? 'n' : ''}">${esc(h.replace(/^\$/, '')) || '<span class="sr">Acciones</span>'}</th>`).join('')}</tr></thead><tbody>${rows.map(r => { const ab = /data-a="([^"]+)" data-id="([^"]*)"/.exec(r.attrs || ''); return `<tr${r.attrs ? ' ' + r.attrs : ''}>${r.cells.map((c, i) => `<td data-l="${esc(heads[i].replace(/^\$/, ''))}" class="${heads[i].startsWith('$') ? 'n' : ''}">${ab && i === 0 ? filaBtn(ab, String(c ?? '')) : c ?? ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${esc(empty)}</div>`;

/* ---------- listas largas: una página a la vez, con buscador y filtros ---------- */
// Toda lista que crece con el uso (movimientos, recibos, conteos, personas, cuotas…) se pinta con lista():
// muestra una página, deja buscar y filtrar, y recuerda en qué página iba cada una. Así ninguna pantalla se alarga sin fin.
// Al escribir en el buscador se repinta solo la tabla: la casilla no se reemplaza, para que el teclado del teléfono no pierda la palabra a medias.
// La lógica (qué filas pasan, cuáles van en la página) está en web/listas.js, con su prueba.
const LISTAS = {};
let imprimiendo = false;   // al imprimir o guardar como PDF cada lista va completa, con sus filtros: en el papel no hay «Siguiente»
const fnum = n => Number(n).toLocaleString('es-CL');
const paresDe = o => Array.isArray(o) ? o.map(x => Array.isArray(x) ? x : [x, x]) : Object.entries(o || {});
// Filtros de una lista. opciones: pares [valor, texto], un objeto, o una función que los saca de las filas. pasa(fila, valor): si la fila queda.
const fSel = (k, label, opciones, pasa, o = {}) => ({ k, label, opciones, pasa, ...o });
const fMes = (de, inicial = '') => ({ k: 'mes', label: 'Mes', todos: 'Todos los meses', inicial, opciones: filas => mesesDe([...filas.map(de), inicial]).map(m => [m, fmes(m)]), pasa: (x, v) => String(de(x) ?? '').startsWith(v) });
const fEstado = () => fSel('estado', 'Estado', filas => [...new Set(filas.map(x => x.estado).filter(Boolean))].map(s => [s, (EST[s] || [s])[0]]), (x, v) => x.estado === v);
// Los botones de página. Van arriba y abajo de la lista; el que no se puede usar queda a la vista, apagado, para que los otros no cambien de lugar.
const pieLista = (k, g, total, que, pos) => g.pags < 2 ? '' : `<div class="pag" role="group" aria-label="Páginas de ${esc(que)}${pos === 'b' ? ', al final de la lista' : ''}"><button type="button" class="sec" data-a="pag" data-id="${esc(k)}:-1:${pos}"${g.p ? '' : ' aria-disabled="true"'}>Anterior</button><span>${fnum(g.desde + 1)} a ${fnum(g.hasta)} de ${fnum(total)}</span><button type="button" class="sec" data-a="pag" data-id="${esc(k)}:1:${pos}"${g.p < g.pags - 1 ? '' : ' aria-disabled="true"'}>Siguiente</button></div>`;
// El buscador y los filtros. En el teléfono los filtros se pliegan bajo «Filtros», que dice cuáles están puestos.
function barraLista(k, { rotulo, buscar = null, defs = [], e, opc, extra = '' }) {
  const plegado = [...document.querySelectorAll('details[data-lfa]')].find(x => x.dataset.lfa === k);
  if (plegado) e.abierto = plegado.open;   // «Filtros» queda como la persona lo tiene en este momento, abierto o cerrado
  const act = defs.filter(d => e.f[d.k]), nombre = d => (paresDe(opc(d)).find(([v]) => String(v) === String(e.f[d.k])) || [0, e.f[d.k]])[1];
  const campos = defs.map(d => `<div><label for="lf-${esc(k)}-${d.k}">${esc(d.label)}</label><select id="lf-${esc(k)}-${d.k}" data-lf="${esc(k)}:${d.k}">${opts(opc(d), e.f[d.k], d.todos || 'Todos')}</select></div>`).join('');
  return `<search class="filtros" aria-label="${esc(rotulo)}">${buscar == null ? '' : `<div class="crece"><label for="lq-${esc(k)}">Buscar</label><input type="search" id="lq-${esc(k)}" data-lq="${esc(k)}" value="${esc(e.q)}" placeholder="${esc(buscar)}" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false"></div>`}
  ${!defs.length ? '' : innerWidth <= 600 ? `<details class="mas masf" data-lfa="${esc(k)}"${e.abierto ? ' open' : ''}><summary>Filtros${act.length ? ': ' + esc(act.map(nombre).join(', ')) : ''}</summary><div class="filtros-c">${campos}</div></details>` : campos}${extra}</search>`;
}
// k: nombre de la lista (único en la pantalla). filas: todas. o.pinta(filasDeLaPágina): su tabla. o.que: cómo se llaman, para quien no ve la pantalla.
// o.texto(fila): de dónde se busca. o.filtros: ver fSel. o.abrirEn(filas): la fila que debe quedar a la vista al abrir. o.n: filas por página.
function lista(k, filas, o) {
  const defs = o.filtros || [], n = imprimiendo ? Infinity : o.n || porPagina(innerWidth);
  const e = S.pg[k] ||= { p: null, q: '', f: Object.fromEntries(defs.map(d => [d.k, d.inicial || ''])), abierto: false };
  const opc = d => typeof d.opciones === 'function' ? d.opciones(filas) : d.opciones;
  // un filtro puesto en algo que ya no está entre las opciones se quita: si no, la lista quedaría filtrada sin que se vea por qué
  for (const d of defs) if (!(d.k in e.f) || (e.f[d.k] && !paresDe(opc(d)).some(([v]) => String(v) === String(e.f[d.k])))) e.f[d.k] = d.k in e.f ? '' : d.inicial || '';
  LISTAS[k] = { ...o, filas, defs, n };
  const conBarra = o.siempre || o.extra || filas.length > cabenEnUna(n) || e.q || defs.some(d => e.f[d.k]);
  return `<div class="lista" data-lista="${esc(k)}" tabindex="-1">${conBarra ? barraLista(k, { rotulo: `Buscar y filtrar ${o.que}`, buscar: o.texto || o.coincide ? o.buscar || '' : null, defs, e, opc, extra: o.extra || '' }) : ''}<div class="lista-c">${cuerpoLista(k)}</div></div>`;
}
function cuerpoLista(k) {
  const L = LISTAS[k], e = S.pg[k];
  const f = filtrar(L.filas, { buscado: e.q, texto: L.texto, coincideCon: L.coincide, defs: L.defs, elegido: e.f });
  if (e.p == null) e.p = L.abrirEn ? paginaDe(L.abrirEn(f), f.length, L.n) : 0;
  const g = imprimiendo ? { p: e.p, pags: 1, desde: 0, hasta: f.length } : pagina(f.length, L.n, e.p), filtrando = !!(e.q.trim() || L.defs.some(d => e.f[d.k]));
  if (!imprimiendo) e.p = g.p;
  L.g = g; L.total = f.length;
  const res = L.resumen ? L.resumen(f, e) : filtrando && f.length ? `<p class="small mut">${f.length === 1 ? '1 resultado' : fnum(f.length) + ' resultados'}</p>` : '';
  if (!f.length) return res + (filtrando && L.filas.length ? `<div class="empty"><p>${esc(L.sinCoincidencias || 'Nada coincide con lo que buscas.')}</p><button type="button" class="sec" data-a="lista-limpiar" data-id="${esc(k)}">Quitar búsqueda y filtros</button></div>` : L.pinta([], f));
  return res + pieLista(k, g, f.length, L.que, 'a') + L.pinta(f.slice(g.desde, g.hasta), f) + pieLista(k, g, f.length, L.que, 'b');
}
const cajaLista = k => [...document.querySelectorAll('[data-lista]')].find(x => x.dataset.lista === k) || null;
function repintarLista(k) {
  const c = cajaLista(k)?.querySelector('.lista-c');
  if (!c || !LISTAS[k]) return null;
  const h = cuerpoLista(k);
  c.innerHTML = h3Suben && $('#view').contains(c) ? subirH3(h) : h;   // los títulos de las tarjetas siguen el nivel del resto de la pantalla
  marcarDesplazables(); return c;
}
const decir = t => { const v = $('#vivo'); if (v) v.textContent = t; };
// Después de cambiar de página: la lista vuelve a verse desde arriba y el foco queda en el mismo botón del paginador de arriba,
// para seguir avanzando con el teclado sin perder el lugar.
function trasCambiarPagina(k, d, pos, g, total, que) {
  const caja = cajaLista(k); if (!caja) return;
  if (pos === 'b') caja.scrollIntoView?.({ block: 'start' });
  [...caja.querySelectorAll('.pag button')].find(b => b.dataset.id === `${k}:${d}:a`)?.focus({ preventScroll: true });
  decir(`Página ${g.p + 1} de ${g.pags} de ${que}: ${fnum(g.desde + 1)} a ${fnum(g.hasta)} de ${fnum(total)}.`);
}

/* ---------- estado ---------- */
// Texto de apoyo de una pantalla: una frase que dice para qué sirve y, plegado, el detalle para quien lo necesite.
const intro = (frase, puntos) => `<p class="lead">${frase}</p>${puntos?.length ? `<details class="mas"><summary>Cómo funciona</summary><ul class="prosa">${puntos.map(x => `<li>${x}</li>`).join('')}</ul></details>` : ''}`;
// Ayuda de un campo: va justo debajo de él; prepararFormularios la une al campo para quien usa lector de pantalla.
const ayuda = t => `<p class="ayuda">${t}</p>`;
const ftime = s => s ? `<time datetime="${esc(String(s).slice(0, 10))}">${esc(fdate(s))}</time>` : '';
const PF = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const fpct = n => PF.format(Math.max(0, Math.min(100, +n || 0))) + '\u00a0%';

const S = { session: null, recovery: false, loaded: false, offline: !navigator.onLine, cfg: {}, fondos: [], custodias: [], cats: [], personas: [], acuerdos: [], movs: [], conteos: [], recibos: [], compromisos: [], obligs: [], cuotas: [], anuls: [], arqueos: [], cierres: [], obs: [], resp: [], adj: [], cartola: [], log: [], logTotal: 0, logListo: false, logCargando: false, logError: null, logDesde: null, ec: null,
  modal: null, busy: false, mfa: null, pub: null, f: {}, pg: {}, cierreP: mesAnt(hoy().slice(0, 7)), saldoF: hoy(), pend: {} };
const me = () => S.personas.find(p => S.session && p.user_id === S.session.user.id && p.activo);
const has = (...r) => !!me() && r.some(x => me().roles.includes(x));
const staff = () => has('admin', 'tesorero', 'contador', 'receptor', 'secretario', 'aprobador', 'revisor');
const veAportes = () => has('tesorero', 'receptor', 'aprobador', 'revisor');
const veTes = () => has('admin', 'tesorero', 'receptor', 'secretario', 'aprobador', 'revisor');
// D6 y S9: quien solo cuenta ofrendas ve una pantalla con lo suyo, y la base no le entrega el libro ni los saldos
const soloConteo = () => staff() && !veTes();
const pname = id => S.personas.find(p => p.id === id)?.nombre || '—';
const fname = id => S.fondos.find(f => f.id === id)?.nombre || '—';
const cname = id => S.custodias.find(c => c.id === id)?.nombre || '—';
const cat = id => S.cats.find(c => c.id === id) || {};
const acu = id => S.acuerdos.find(a => a.id === id);
const acuTxt = a => a ? `${a.organo === 'asamblea' ? 'Asamblea' : 'Directorio'} ${fdate(a.fecha)}${a.numero ? ' · ' + a.numero : ''}: ${a.materia}` : '';
const adjDe = (ent, id) => S.adj.filter(a => a.entidad === ent && a.entidad_id === id);
const cuenta = m => m.estado === 'vigente' || m.estado === 'por_aprobar';
const cerrado = fecha => S.cierres.some(c => c.periodo === String(fecha).slice(0, 7) && c.estado === 'cerrado');
// asientos: cada movimiento suma o resta en su fondo y custodia (un traspaso genera dos)
const asientos = () => S.movs.filter(cuenta).flatMap(m => m.tipo === 'traspaso'
  ? [{ m, fondo: m.fondo_id, cust: m.custodia_id, imp: -m.monto }, { m, fondo: m.fondo_destino_id, cust: m.custodia_destino_id, imp: +m.monto }]
  : [{ m, fondo: m.fondo_id, cust: m.custodia_id, imp: m.tipo === 'ingreso' ? +m.monto : m.tipo === 'egreso' ? -m.monto : m.signo * m.monto }]);
const saldo = (pred, hasta) => asientos().filter(a => pred(a) && (!hasta || a.m.fecha <= hasta)).reduce((s, a) => s + a.imp, 0);
const sign = m => m.tipo === 'ingreso' ? +m.monto : m.tipo === 'egreso' ? -m.monto : m.tipo === 'ajuste' ? m.signo * m.monto : 0;

const VIEWS = () => {
  const metas = (S.metas || []).length ? [['metas', 'Metas']] : [];     // quien no es de tesorería ve la pestaña solo si hay metas publicadas para los miembros
  if (!staff()) return [['mios', 'Mis aportes'], ...metas, ['guia', 'Guía'], ['cuenta', 'Mi cuenta']];
  if (soloConteo()) return [['inicio', 'Inicio'], ['ofrendas', 'Ofrendas'], ...metas, ['guia', 'Guía'], ['cuenta', 'Mi cuenta']];
  return [['inicio', 'Inicio'], ['ofrendas', 'Ofrendas'], ...(veAportes() ? [['recibos', 'Recibos del templo']] : []), ['libro', 'Libro'], ['saldos', 'Saldos y arqueo'],
    ...(has('aprobador') ? [['aprobar', 'Por aprobar']] : []), ['cierre', 'Cierre mensual'], ['balance', 'Balance anual'], ['obligaciones', 'Deudas'], ['metas', 'Metas'], ['inventario', 'Inventario'], ['personas', 'Personas'], ['acuerdos', 'Acuerdos'],
    ['revision', 'Revisión'], ...(has('tesorero') ? [['cartola', 'Cartola']] : []), ...(has('admin', 'tesorero', 'aprobador', 'revisor') ? [['bitacora', 'Bitácora']] : []),
    ...(has('admin', 'tesorero') ? [['config', 'Configuración']] : []), ['guia', 'Guía'], ['cuenta', 'Mi cuenta']];
};
// D2: cinco grupos en la fila principal; las pestañas del grupo van en una segunda fila
const GRUPOS = [['inicio', 'Inicio', ['inicio', 'guia']], ['registrar', 'Registrar', ['ofrendas', 'recibos']], ['libro', 'Libro', ['libro', 'saldos', 'obligaciones', 'metas', 'inventario', 'acuerdos']],
  ['control', 'Control', ['aprobar', 'cierre', 'balance', 'revision', 'cartola', 'bitacora']], ['ajustes', 'Ajustes', ['personas', 'config', 'cuenta']]];
function navHtml(v) {
  const vs = VIEWS(), nombre = Object.fromEntries(vs), cnt = k => k === 'aprobar' && nAprobar() ? ` <span class="cnt">${nAprobar()}</span>` : '';
  const grupos = GRUPOS.map(([g, t, ks]) => [g, t, ks.filter(k => nombre[k])]).filter(([, , ks]) => ks.length);
  if (vs.length <= 4 || grupos.length < 3) return { nav: vs.map(([k, t]) => `<a href="#${k}" class="${k === v ? 'on' : ''}"${k === v ? ' aria-current="page"' : ''}>${ico(k)}<span>${t}${cnt(k)}</span></a>`).join(''), sub: '' };
  const act = grupos.find(([, , ks]) => ks.includes(v)) || grupos[0];
  return {
    nav: grupos.map(([g, t, ks]) => `<a href="#${ks[0]}" class="${g === act[0] ? 'on' : ''}"${g === act[0] ? ' aria-current="true"' : ''}>${ico(ks.length === 1 ? ks[0] : g)}<span>${ks.length === 1 ? nombre[ks[0]] : t}${ks.includes('aprobar') ? cnt('aprobar') : ''}</span></a>`).join(''),
    sub: act[2].length > 1 ? act[2].map(k => `<a href="#${k}" class="${k === v ? 'on' : ''}"${k === v ? ' aria-current="page"' : ''}>${ico(k)}${nombre[k]}${cnt(k)}</a>`).join('') : ''
  };
}
const view = () => { const h = location.hash.slice(1); return VIEWS().some(v => v[0] === h) ? h : VIEWS()[0][0]; };

/* ---------- datos ---------- */
async function all(table, order = 'id', asc = true) {
  const out = []; let from = 0;
  for (;;) {
    const { data, error } = await sb.from(table).select('*').order(order, { ascending: asc }).range(from, from + 999);
    if (error) throw error;
    out.push(...data); if (data.length < 1000) return out; from += 1000;
  }
}
// Metas con su avance. La base lo calcula en cada llamada desde los movimientos vigentes; aquí no se guarda ni se suma nada.
// Si falla (sin señal, o la base aún no tiene esta función) se conserva lo último recibido: las metas nunca impiden usar la app.
async function cargarMetas() {
  try { const { data, error } = await sb.rpc('avance_metas', {}); if (error) throw error; return { metas: data?.metas || [], metasAl: data?.al || null, metasErr: false }; }
  catch (e) { if (!esRed(e)) console.warn('[tesorería] metas:', e.code || '', e.message || e); return { metas: S.metas || [], metasAl: S.metasAl || null, metasErr: true }; }
}
// Inventario (estatuto, art. 26 e). Si la base aún no tiene la tabla, la pantalla queda vacía y el resto de la app sigue.
async function cargarBienes() {
  try { const { data, error } = await sb.from('bienes').select('*').order('folio'); if (error) throw error; return data || []; }
  catch (e) { if (!esRed(e)) console.warn('[tesorería] inventario:', e.code || '', e.message || e); return S.bienes || []; }
}
async function load() {
  const [cfg, personas, consents] = await Promise.all([sb.from('config').select('*').maybeSingle().then(r => r.data || {}), all('personas', 'nombre'), cargarConsents()]);
  Object.assign(S, { cfg, personas, consents });
  if (!me()) { S.loaded = true; return; }
  const pm = cargarMetas();
  if (!staff()) { const [ec, ent, fondos, metas] = await Promise.all([rpc('estado_cuenta', {}), rpc('mis_entregas', {}), all('fondos'), pm]); Object.assign(S, { ec, entregas: ent || [], fondos, ...metas, loaded: true }); return; }
  const pc = rpc('conteos_por_confirmar', {});
  if (soloConteo()) {
    const [fondos, custodias, cats, conteos, anuls, adj, ciegos, arqueos, eq] = await Promise.all([all('fondos'), all('custodias'), all('categorias', 'nombre'),
      all('conteos', 'folio', false), all('anulaciones', 'solicitado_at', false), all('adjuntos', 'subido_at'), pc, rpc('arqueos_por_confirmar', {}), rpc('equipo', {})]);
    Object.assign(S, { fondos, custodias, cats, conteos: unirCiegos(conteos, ciegos), anuls, adj, arqueos: arqueos || [], acuerdos: [], movs: [], recibos: [], compromisos: [], obligs: [], cuotas: [], bienes: [],
      cierres: [], obs: [], resp: [], cartola: [], personas: [...personas, ...(eq || []).filter(x => !personas.some(p => p.id === x.id)).map(x => ({ ...x, roles: [], activo: true }))], ...await pm, loaded: true });
    guardarCache(); return;
  }
  const [fondos, custodias, cats, acuerdos, movs, conteos, recibos, compromisos, obligs, cuotas, anuls, arqueos, cierres, obs, resp, adj, cartola, ciegos] = await Promise.all([
    all('fondos'), all('custodias'), all('categorias', 'nombre'), all('acuerdos', 'fecha', false), all('v_movimientos', 'folio', false), all('conteos', 'folio', false),
    all('recibos', 'folio', false), all('compromisos', 'inicio'), all('obligaciones', 'created_at'), all('v_cuotas', 'vencimiento'), all('anulaciones', 'solicitado_at', false),
    all('arqueos', 'folio', false), all('cierres', 'periodo', false), all('observaciones', 'created_at', false), all('observacion_respuestas', 'created_at'), all('adjuntos', 'subido_at'),
    has('tesorero') ? all('cartola_lineas', 'fecha', false) : [], pc]);
  const bienes = await cargarBienes();
  Object.assign(S, { fondos, custodias, cats, acuerdos, movs, conteos: unirCiegos(conteos, ciegos), recibos, compromisos, obligs, cuotas, anuls, arqueos, cierres, obs, resp, adj, cartola, bienes, ...await pm, loaded: true });
  guardarCache();
}
// S8: los conteos por confirmar de otra persona llegan sin montos (la base no los entrega)
function unirCiegos(conteos, ciegos) {
  const l = [...conteos, ...(ciegos || []).filter(x => !conteos.some(c => c.id === x.id)).map(x => ({ ...x, estado: 'por_confirmar', efectivo: null, transferencias: null, ciego: true }))];
  return l.sort((a, b) => b.folio - a.folio);
}
// Respuestas al aviso de datos (cada persona ve las suyas; tesorería, las de todos). null: la base aún no tiene la tabla.
const cargarConsents = () => sb.from('consentimientos').select('persona_id,version,decision,created_at').order('created_at').then(r => (r.error ? null : r.data || []), () => null);
const ultimaRespuesta = id => (S.consents || []).filter(c => c.persona_id === id).at(-1) || null;
// Pide el aviso a quien no lo aceptó en su versión vigente. Sin la tabla (base anterior) o sin conexión no bloquea a nadie.
const enApp = p => !!p?.consentimiento && ultimaRespuesta(p.id)?.decision === 'acepta';   // lo aceptó la persona misma: solo ella lo retira
const debeConsentir = p => !!p && p.tipo === 'persona' && Array.isArray(S.consents) && !S.offline && (u => !u || u.decision !== 'acepta' || u.version !== AVISO_DATOS.version)(ultimaRespuesta(p.id));
let huellaAviso = null;
const huellaDelAviso = async () => huellaAviso ??= await sha256(new Blob([JSON.stringify(AVISO_DATOS)]));
async function refresh() {
  try { await load(); S.offline = false; }
  catch (e) { if (esRed(e) && leerCache()) { S.offline = true; S.loaded = true; } else toast(errMsg(e), true); }
  draw(); sincronizar();
}
const esRed = esErrorDeRed;
// Todo error llega a la persona en español y diciendo qué hacer (web/validar.js); el detalle técnico queda en la consola para quien dé soporte.
function errMsg(e) { const m = errorEnEspanol(e); if (e && m !== e.message) console.warn('[tesorería]', e.code || e.status || '', e.message || e); return m; }
// D13: un aviso de éxito se va solo; uno de error se queda hasta que la persona lo cierra (o llega el siguiente). ms: lo hace temporal.
function toast(msg, err, ms) {
  const t = $('#toast'); clearTimeout(t._h);
  t.setAttribute('role', err ? 'alert' : 'status'); t.setAttribute('aria-live', err ? 'assertive' : 'polite');
  t.innerHTML = `<span>${esc(msg)}</span>${err && !ms ? ' <button type="button" class="tx" data-a="toast-x">Cerrar</button>' : ''}`;
  t.className = 'on' + (err ? ' err' : '');
  if (!err || ms) t._h = setTimeout(cerrarToast, ms || 4500);
}
function cerrarToast() { const t = $('#toast'); clearTimeout(t._h); t.className = ''; t.textContent = ''; }
async function rpc(fn, args) { S.llamadas?.add(fn); const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; }
// D5: qué partes de los datos cambia cada función; lo que no está aquí recarga todo
const FLUJO = ['movs', 'conteos', 'recibos', 'cuotas', 'obligs', 'anuls', 'arqueos', 'metas'];
const CAMBIA = Object.assign(Object.fromEntries(['crear_conteo', 'confirmar_conteo', 'recibir_conteo', 'registrar_recibo', 'registrar_movimiento', 'aprobar_movimiento', 'justificar',
  'confirmar_entrega', 'solicitar_anulacion', 'registrar_arqueo', 'confirmar_arqueo'].map(f => [f, FLUJO])),
  { guardar_bien: ['bienes'], dar_baja_bien: ['bienes'], justificar: [...FLUJO, 'obligs'], adjuntar: [...FLUJO, 'adj'], asignar_roles: ['personas'], crear_observacion: ['obs', 'resp'], responder_observacion: ['obs', 'resp'], guardar_meta: ['metas'] });
const CARGAS = {
  metas: cargarMetas,
  conteos: async () => ({ conteos: unirCiegos(await all('conteos', 'folio', false), await rpc('conteos_por_confirmar', {})) }),
  movs: async () => ({ movs: soloConteo() ? [] : await all('v_movimientos', 'folio', false) }), recibos: async () => ({ recibos: soloConteo() ? [] : await all('recibos', 'folio', false) }),
  cuotas: async () => ({ cuotas: soloConteo() ? [] : await all('v_cuotas', 'vencimiento') }), obligs: async () => ({ obligs: soloConteo() ? [] : await all('obligaciones', 'created_at') }), bienes: async () => ({ bienes: soloConteo() ? [] : await cargarBienes() }),
  anuls: async () => ({ anuls: await all('anulaciones', 'solicitado_at', false) }), adj: async () => ({ adj: await all('adjuntos', 'subido_at') }),
  arqueos: async () => ({ arqueos: soloConteo() ? (await rpc('arqueos_por_confirmar', {})) || [] : await all('arqueos', 'folio', false) }),
  personas: async () => { const personas = await all('personas', 'nombre'); if (!soloConteo()) return { personas }; const eq = await rpc('equipo', {}) || []; return { personas: [...personas, ...eq.filter(x => !personas.some(p => p.id === x.id)).map(x => ({ ...x, roles: [], activo: true }))] }; },
  obs: async () => ({ obs: soloConteo() ? [] : await all('observaciones', 'created_at', false) }), resp: async () => ({ resp: soloConteo() ? [] : await all('observacion_respuestas', 'created_at') })
};
async function recargar(llamadas) {
  const partes = new Set(); let todo = !llamadas.size || !staff();
  for (const f of llamadas) { if (!CAMBIA[f]) { todo = true; break; } CAMBIA[f].forEach(x => partes.add(x)); }
  if (todo) return load();
  const res = await Promise.all([...partes].map(k => CARGAS[k]())); res.forEach(r => Object.assign(S, r)); guardarCache();
}
async function run(fn, ok) {
  if (S.busy) return false; S.busy = true; document.body.style.cursor = 'progress'; document.body.classList.add('ocupado'); $('#view').setAttribute('aria-busy', 'true');
  // El botón que se tocó dice «Guardando…» mientras la base responde: en un teléfono con poca señal, es lo que avisa que el toque sí llegó.
  const b = S.boton?.tagName === 'BUTTON' && document.contains(S.boton) ? S.boton : null, soltar = ocupar(b, TEXTO_OCUPADO[b?.dataset.a || b?.form?.dataset.f] || 'Guardando…');
  S.llamadas = new Set();
  try { const r = await fn(); const ll = S.llamadas; S.llamadas = null; S.bal = null; if (ok) toast(ok); await recargar(ll); draw(); return r === undefined || r === null || r === '' || r === false ? true : r; }
  catch (e) { toast(errMsg(e), true); return false; }
  finally { S.busy = false; S.llamadas = null; document.body.style.cursor = ''; document.body.classList.remove('ocupado'); $('#view').removeAttribute('aria-busy');
    soltar(); }
}
// Un botón ocupado muestra qué está pasando («Entrando…», «Revisando el archivo…») con un círculo que gira, y no acepta un segundo toque.
// Conserva su ancho para que nada salte. Devuelve la función que lo deja como estaba.
function ocupar(b, texto) {
  if (!b || b.tagName !== 'BUTTON' || b.dataset.ocupado) return () => { };
  const antes = b.innerHTML; b.dataset.ocupado = '1'; b.style.minWidth = b.getBoundingClientRect().width + 'px';
  b.innerHTML = `<span class="giro" aria-hidden="true"></span><span>${esc(texto)}</span>`; b.setAttribute('aria-busy', 'true');
  return () => { if (!b.dataset.ocupado) return; delete b.dataset.ocupado; b.removeAttribute('aria-busy'); b.style.minWidth = ''; if (b.isConnected) b.innerHTML = antes; };
}
// Qué dice el botón mientras espera, según la acción (data-a) o el formulario (data-f). Si no está aquí: «Guardando…» o «Cargando…».
const TEXTO_OCUPADO = { auth: 'Entrando…', reset: 'Enviando el enlace…', invitar: 'Enviando…', mfa: 'Verificando el código…', 'mfa-enroll': 'Verificando el código…', newpass: 'Guardando la contraseña…',
  historia: 'Revisando el archivo…', 'historia-importar': 'Importando…', comprobantes: 'Revisando la carpeta…', cartola: 'Importando la cartola…', cuotas: 'Revisando la tabla…',
  adjuntar: 'Subiendo el archivo…', 'entrega-foto': 'Subiendo la foto…', firma: 'Guardando la firma…', exportar: 'Preparando el archivo…', imprimir: 'Preparando…' };

/* ---------- sin conexión: copia local de listas y cola de registros ---------- */
const CK = 'tes-cache', QK = 'tes-cola', RK = 'tes-rechazados';
// S13: en el teléfono queda solo lo necesario para registrar sin señal, y se borra al salir
function guardarCache() {
  try {
    const uid = S.session?.user?.id, yo = me(), emite = has('receptor', 'tesorero');
    const comps = emite ? S.compromisos.filter(c => c.activo).map(c => ({ id: c.id, persona_id: c.persona_id, cuota: c.cuota, periodicidad: c.periodicidad, inicio: c.inicio, activo: true })) : [];
    const personas = S.personas.filter(p => p.id === yo?.id || (emite && p.tipo === 'persona' && p.consentimiento && !p.anonimizado))
      .map(p => p.id === yo?.id ? { id: p.id, nombre: p.nombre, user_id: p.user_id, roles: p.roles, activo: p.activo, tipo: p.tipo, consentimiento: p.consentimiento } : { id: p.id, nombre: p.nombre, roles: [], activo: true, tipo: p.tipo, consentimiento: true });
    localStorage.setItem(CK, JSON.stringify({ uid, cfg: S.cfg, personas, fondos: S.fondos, custodias: S.custodias, cats: S.cats, compromisos: comps }));
  } catch { }
}
function leerCache() {
  try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (!c || c.uid !== S.session?.user?.id) return false; Object.assign(S, { cfg: c.cfg, personas: c.personas, fondos: c.fondos, custodias: c.custodias, cats: c.cats, compromisos: c.compromisos }); return true; } catch { return false; }
}
// S15: cada registro guardado sin señal lleva el usuario que lo anotó y solo se envía con su sesión.
// Así, si otra persona entra en el mismo teléfono, no registra a su nombre lo que anotó la anterior.
const leerLista = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const mio = x => !x.uid || x.uid === S.session?.user?.id;
const guardarLista = (k, q) => localStorage.setItem(k, JSON.stringify([...leerLista(k).filter(x => !mio(x)), ...q]));
function borrarCopiaLocal() { try { localStorage.removeItem(CK); guardarLista(QK, []); guardarLista(RK, []); } catch { } }
const cola = () => leerLista(QK).filter(mio);
const setCola = q => guardarLista(QK, q);
// S11: lo que la base rechaza al sincronizar queda a la vista hasta que alguien lo resuelva
const rechazados = () => leerLista(RK).filter(mio);
const setRechazados = q => guardarLista(RK, q);
// Guarda en el teléfono si no hay señal. El id de cliente evita duplicados al sincronizar (prueba 12).
async function enviarOEncolar(fn, args, etiqueta) {
  try { return { ok: true, data: await rpc(fn, args) }; }
  catch (e) {
    if (!esRed(e)) throw e;
    setCola([...cola(), { fn, args, etiqueta, at: new Date().toISOString(), uid: S.session?.user?.id }]);
    S.offline = true; return { ok: false };
  }
}
let sincronizando = false;
async function sincronizar() {
  if (sincronizando || !S.session || !cola().length || !navigator.onLine) return;
  sincronizando = true; let n = 0;
  try {
    for (const item of cola()) {
      try { await rpc(item.fn, item.args); n++; setCola(cola().filter(x => x.args.p_cliente !== item.args.p_cliente)); }
      catch (e) { if (esRed(e)) break; setRechazados([...rechazados(), { ...item, error: errMsg(e), rechazado_at: new Date().toISOString() }]); setCola(cola().filter(x => x.args.p_cliente !== item.args.p_cliente)); toast(`«${item.etiqueta}» no se pudo registrar. Quedó en la lista de registros rechazados.`, true); }
    }
  } finally { sincronizando = false; }
  if (n) { toast(`${n} registro(s) guardados sin señal se enviaron.`); await load().catch(() => { }); S.offline = false; }
  draw();
}
// Cambio de dirección. Lo guardado sin señal queda en este teléfono, atado a esta dirección: primero se envía y después se pasa a la principal.
// Si queda algo que no se pudo enviar (o un rechazo sin resolver), la app avisa y no se va, salvo que la persona lo pida.
let trasladoForzado = false;
const pendientesAqui = () => leerLista(QK).length + leerLista(RK).length;   // de cualquier persona que use este teléfono
async function trasladar() {
  const destino = destinoTraslado(PRINCIPAL, location.href); if (!destino) return;
  if (S.session && navigator.onLine && cola().length) await sincronizar();
  if (pendientesAqui() && !trasladoForzado) { if (S.traslado !== pendientesAqui()) { S.traslado = pendientesAqui(); draw(); } return; }
  location.replace(destinoTraslado(PRINCIPAL, location.href) || destino);
}
addEventListener('online', () => { S.offline = false; refresh(); });
addEventListener('offline', () => { S.offline = true; draw(); });

/* ---------- archivos (A6: se guarda la huella y nunca se reemplaza) ---------- */
const sha256 = async blob => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
async function subirArchivo(f0, entidad, id, meta = {}) {
  const f = await comprimir(f0);   // fotos a 2.000 px en WebP (o JPEG), solo si pesan menos (web/comprobantes.js)
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) throw new Aviso('Solo fotos (JPG, PNG, WEBP) o PDF.');
  if (f.size > 10 * 1024 * 1024) throw new Aviso('El archivo supera 10 MB.');
  const safe = (f.name || 'archivo').normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-80);
  const path = `${entidad}/${id}/${uuid()}-${safe}`;
  const h = await sha256(f);
  const { error } = await sb.storage.from('respaldos').upload(path, f, { contentType: f.type, upsert: false });
  if (error) throw error;
  await rpc('adjuntar', { p_entidad: entidad, p_entidad_id: id, p_path: path, p_nombre: f0.name || safe, p_mime: f.type, p_bytes: f.size, p_sha256: h,
    p_tipo_doc: meta.tipo_doc || 'otro', p_numero: meta.numero || null, p_emisor: meta.emisor || null, p_fecha_doc: meta.fecha_doc || null });
}
async function subir(form, entidad, id) {
  const inp = form.querySelector('input[type=file]'); if (!inp?.files?.length) return 0;
  const fd = new FormData(form), meta = { tipo_doc: fd.get('tipo_doc'), numero: fd.get('doc_numero'), emisor: fd.get('doc_emisor'), fecha_doc: fd.get('doc_fecha') || null };
  for (const f of inp.files) await subirArchivo(f, entidad, id, meta);
  return inp.files.length;
}
const fileIn = (tipoDef = 'boleta', conDatos = true) => `<fieldset class="fs"><legend>Comprobante (foto o PDF)</legend><input type="file" name="adj" multiple accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment">
  ${conDatos ? `<details class="mas"><summary>Datos del documento (opcional)</summary><div class="f2"><div><label>Tipo de documento</label><select name="tipo_doc">${opts(TIPODOC, tipoDef)}</select></div><div><label>Número</label><input name="doc_numero" inputmode="numeric"></div><div><label>Emisor</label><input name="doc_emisor"></div><div><label>Fecha del documento</label><input type="date" name="doc_fecha"></div></div></details>` : `<input type="hidden" name="tipo_doc" value="${tipoDef}">`}</fieldset>`;
const atts = list => list.length ? `<div class="atts">${list.map(a => `<button type="button" class="att" data-a="abrir" data-id="${esc(a.id)}"><span class="th" data-th="${/^image/.test(a.mime) ? esc(a.path) : ''}">${/pdf/.test(a.mime) ? 'PDF' : ''}</span><span>${esc(TIPODOC[a.tipo_doc] || a.tipo_doc)}${a.numero ? ' N° ' + esc(a.numero) : ''}</span><span class="mut">${fts(a.subido_at)} · huella ${esc(a.sha256.slice(0, 8))}…</span></button>`).join('')}</div>` : '<p class="small mut">Sin comprobante adjunto.</p>';
async function thumbs() {
  const els = [...document.querySelectorAll('[data-th]')].filter(e => e.dataset.th && !e.style.backgroundImage); if (!els.length) return;
  const { data } = await sb.storage.from('respaldos').createSignedUrls(els.map(e => e.dataset.th), 3600);
  (data || []).forEach((d, i) => { if (d?.signedUrl && /^https?:|^data:/.test(d.signedUrl)) els[i].style.backgroundImage = `url("${d.signedUrl.replace(/"/g, '%22')}")`; });
}

/* ---------- modal ---------- */
// D14: al abrir, el foco entra al diálogo y el resto de la página queda inerte; al cerrar, el foco vuelve a donde estaba.
const FONDO = ['.skip', 'header.top', '#sub', '#net', '#view'];
let volverA = null;
function openM(m) {
  if (!S.modal) { const a = document.activeElement; volverA = a && a !== document.body ? { el: a, sel: a.id ? '#' + a.id : a.dataset?.a ? `[data-a="${a.dataset.a}"]${a.dataset.id ? `[data-id="${a.dataset.id}"]` : ''}` : '' } : null; }
  S.modal = m; $('#md').innerHTML = ''; renderModal(true); $('#ov').classList.add('on');
  FONDO.forEach(q => $(q)?.setAttribute('inert', ''));
  // El foco va al primer campo del formulario. El buscador de una lista no cuenta: en el teléfono abriría el teclado encima de lo que se vino a mirar.
  setTimeout(() => ($('#md').querySelector('input:not([type=hidden]):not([data-lq]):not([aria-hidden=true]),select,textarea') || $('#md')).focus(), 30);   // un adjunto también: se ve como botón «Elegir…» (web/controles.js)
}
function closeM() {
  const abierto = !!S.modal; S.modal = null; $('#ov').classList.remove('on'); $('#md').innerHTML = '';
  FONDO.forEach(q => $(q)?.removeAttribute('inert'));
  const v = volverA; volverA = null; if (!abierto) return;
  setTimeout(() => { if (S.modal) return; let el = v && document.contains(v.el) ? v.el : null; try { el ||= v?.sel ? document.querySelector(v.sel) : null; } catch { } (el || $('#view')).focus({ preventScroll: !el }); }, 60);
}
// Tocar fuera del diálogo o presionar Escape no descarta sin preguntar lo que la persona ya escribió.
function pedirCierre() { if (S.modal?.sucio && !confirm('¿Cerrar sin guardar? Se perderá lo que escribiste.')) return; closeM(); }

/* ---------- formularios: validación en español y errores junto al campo ---------- */
const DINERO = { monto: 0, cuota: 0, efectivo: 1, transferencias: 1, tope: 1, capital: 1, contado: 1 };   // 1: el campo acepta cero
const visible = el => el.type !== 'hidden' && !el.closest('[hidden]') && el.getClientRects().length > 0;
const nuevoId = () => 'c' + Math.random().toString(36).slice(2, 9);
// Deja cada formulario listo: tipo de teclado, largo máximo, miles con punto, monto en palabras y campos obligatorios marcados.
function prepararFormularios(root) {
  for (const f of root.querySelectorAll('form')) {
    f.noValidate = true;   // los mensajes los escribe la app, en español y junto a cada campo
    const etiquetas = [...f.querySelectorAll('label[for]')];
    for (const el of f.elements) {
      if (!el.name || el.type === 'hidden' || el.tagName === 'BUTTON' || el.tagName === 'FIELDSET') continue;
      const texto = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && ['text', 'email', 'tel', 'url', 'search'].includes(el.type));
      if (el.name in DINERO && el.tagName === 'INPUT' && el.type === 'text') {
        el.dataset.v = DINERO[el.name] ? 'monto0' : 'monto'; el.inputMode = 'numeric'; el.autocomplete = 'off';
        if (el.value) el.value = montoFormatear(String(el.value).replace(/\D/g, ''));
        if (!el.nextElementSibling?.classList.contains('palabras')) el.insertAdjacentHTML('afterend', '<p class="palabras" aria-live="polite"></p>');
        enPalabras(el);
      }
      else if (el.name === 'rut') { el.dataset.v = 'rut'; el.autocomplete = 'off'; el.placeholder ||= '12.345.678-5'; if (rutValido(el.value)) el.value = rutMostrar(el.value); }
      else if (el.type === 'email') {
        el.dataset.v = 'email'; el.autocapitalize = 'none'; el.spellcheck = false; el.setAttribute('inputmode', 'email');
        // Mientras se escribe, el navegador (o el teclado del teléfono) ofrece el correo completo: nombre@gmail.com, nombre@hotmail.com…
        if (!el.getAttribute('list')) { el.id ||= nuevoId(); const dl = document.createElement('datalist'); dl.id = el.id + '-dom'; el.after(dl); el.setAttribute('list', dl.id); }
      }
      // El teléfono y los nombres son de otra persona: el navegador no debe rellenarlos con los datos de quien usa la app.
      else if (el.name === 'telefono') { el.dataset.v = 'telefono'; el.type = 'tel'; el.setAttribute('inputmode', 'tel'); el.autocomplete = 'off'; if (f.elements.pais) ajustarPais(f.elements.pais); }
      else if (el.dataset.v === 'nombres' || el.dataset.v === 'apellido') { el.autocapitalize = 'words'; el.spellcheck = false; el.autocomplete = 'off'; el.maxLength = el.dataset.v === 'nombres' ? NOMBRES_MAX : APELLIDO_MAX; }
      else if (el.type === 'password' && el.getAttribute('autocomplete') === 'new-password') el.dataset.v = 'clave';
      if (texto && !(el.maxLength > 0)) { const n = largoDe(f.dataset.f, el.name); if (n) el.maxLength = n; }
      if (el.type === 'date') { el.min ||= FECHA_MIN; el.max ||= FECHA_MAX; }
      if (el.required) { el.setAttribute('aria-required', 'true'); if (el.id) etiquetas.find(l => l.htmlFor === el.id)?.classList.add('req'); }
      if (el.type === 'file' && !el.getAttribute('aria-label') && !etiquetas.some(l => l.htmlFor === el.id && el.id)) el.setAttribute('aria-label', 'Comprobante: foto o PDF');
    }
    // Cada ayuda queda unida al campo que explica: quien usa lector de pantalla la oye al llegar al campo.
    for (const a of f.querySelectorAll('p.ayuda:not(.req-nota)')) {
      let c = a.previousElementSibling;
      while (c && c.matches('.palabras,.err-campo,datalist,.sug-msg,p.ayuda')) c = c.previousElementSibling;
      if (c?.matches('.tel,label.chk')) c = c.querySelector('input');
      if (!c || !/^(INPUT|SELECT|TEXTAREA)$/.test(c.tagName)) continue;
      a.id ||= (c.id ||= nuevoId()) + '-ay';
      const d = new Set((c.getAttribute('aria-describedby') || '').split(' ').filter(Boolean)); d.add(a.id); c.setAttribute('aria-describedby', [...d].join(' '));
    }
    // El asterisco de los campos obligatorios se explica una vez por formulario.
    const campos = [...f.elements].filter(e => e.name && e.type !== 'hidden' && e.tagName !== 'BUTTON' && e.tagName !== 'FIELDSET');
    if (campos.length > 3 && campos.some(e => e.required) && !f.querySelector('.req-nota')) f.insertAdjacentHTML('afterbegin', '<p class="ayuda req-nota"><span class="ast" aria-hidden="true">*</span> Dato obligatorio</p>');
  }
}
// Teléfono: el país elegido fija el ejemplo y la ayuda; el número se escribe sin el código.
function ajustarPais(ps) {
  const el = ps.form?.elements.telefono, p = paisDe(ps.value); if (!el) return;
  el.placeholder = p ? p.ejemplo : '+44 20 7946 0958';
  const ay = document.getElementById((el.id || '') + '-ay');
  if (ay) ay.textContent = p ? `Sin el +${p.codigo}. Ejemplo: ${p.ejemplo}` : 'Escribe el número completo, con el + y el código del país.';
  if (el.getAttribute('aria-invalid') === 'true') errorDeCampo(el, revisarCampo(el));
}
function formatearTelefono(el) {
  const ps = el.form?.elements.pais, v = el.value.trim(); if (!ps || !v || telefonoRevisar(ps.value, v)) return;   // con un error se deja como está, para corregirlo
  const s = telefonoSeparar(telefonoUnir(ps.value, v));
  if (s.pais !== ps.value) { ps.value = s.pais; ajustarPais(ps); }     // pegó un número de otro país: el país se corrige solo
  el.value = s.pais ? telefonoMostrar(telefonoUnir(s.pais, s.numero), { nacional: true }) : s.numero;
}
// Correo: si el dominio parece un proveedor conocido mal escrito, se propone la corrección. Nunca se cambia sin que la persona lo pida.
function sugerirCorreo(el) {
  const id = (el.id ||= nuevoId()) + '-sug'; document.getElementById(id)?.remove();
  const s = emailSugerir(el.value); if (!s) return;
  const p = document.createElement('p'); p.id = id; p.className = 'sug-msg'; p.setAttribute('role', 'status'); p.dataset.t = Date.now();
  p.innerHTML = `¿Quisiste decir <b>${esc(s)}</b>? <button type="button" class="lnk" data-a="correo-usar" data-id="${esc(el.id)}" data-correo="${esc(s)}">Usar ese correo</button>`;
  (document.getElementById(el.id + '-err') || el.list || el).insertAdjacentElement('afterend', p);
}
function enPalabras(el) {
  const p = el.nextElementSibling; if (!p?.classList.contains('palabras')) return;
  const r = montoLeer(el.value, { permiteCero: true }); p.textContent = r.ok && r.valor > 0 ? montoEnPalabras(r.valor) : '';
}
function errorDeCampo(el, msg) {
  el.id ||= nuevoId();
  const id = el.id + '-err', desc = new Set((el.getAttribute('aria-describedby') || '').split(' ').filter(Boolean)); let p = document.getElementById(id);
  if (!msg) { el.removeAttribute('aria-invalid'); p?.remove(); desc.delete(id); }
  else {
    if (!p) { p = document.createElement('p'); p.id = id; p.className = 'err-campo'; const sig = el.nextElementSibling; const ancla = el.closest('.tel') || el.closest('.ctl') || (sig?.classList.contains('palabras') || sig?.tagName === 'DATALIST' ? sig : ['checkbox', 'radio'].includes(el.type) ? (el.closest('.seg') || el.closest('label') || el) : el); ancla.insertAdjacentElement('afterend', p); }
    p.textContent = msg; el.setAttribute('aria-invalid', 'true'); desc.add(id);
  }
  desc.size ? el.setAttribute('aria-describedby', [...desc].join(' ')) : el.removeAttribute('aria-describedby');
}
function revisarCampo(el) {
  let msg = mensajeDeCampo(el);
  const v = String(el.value ?? '').trim(), k = el.dataset.v;
  if (!msg && v && k) {
    if (k === 'rut' && !rutValido(v)) msg = 'El RUT no es válido. Revisa los números y el dígito verificador.';
    else if (k === 'email' && !emailValido(v)) msg = 'Escribe un correo válido, como nombre@dominio.cl.';
    else if (k === 'telefono') msg = telefonoRevisar(el.form?.elements.pais ? el.form.elements.pais.value : 'CL', v);
    else if (k === 'nombres') msg = nombreRevisar(v, { que: 'los nombres', max: NOMBRES_MAX });
    else if (k === 'apellido') msg = nombreRevisar(v, { que: el.dataset.que || 'el apellido', max: APELLIDO_MAX });
    else if (k === 'monto' || k === 'monto0') { const r = montoLeer(v, { permiteCero: k === 'monto0' }); if (!r.ok) msg = r.error; }
    else if (k === 'clave') msg = claveRevisar(el.value, { email: S.session?.user?.email || '' });
  }
  return msg;
}
// Revisa el formulario completo, deja cada mensaje junto a su campo y lleva el foco al primero que falta corregir.
function validarFormulario(f) {
  let primero = null, n = 0; const grupos = new Set();
  for (const el of f.elements) {
    if (!el.name || el.disabled || el.tagName === 'BUTTON' || el.tagName === 'FIELDSET' || !visible(el)) continue;
    if (el.type === 'radio') { if (grupos.has(el.name)) continue; grupos.add(el.name); }
    const msg = revisarCampo(el); errorDeCampo(el, msg);
    if (msg) { n++; primero ||= el; }
  }
  if (primero) { primero.focus(); primero.scrollIntoView?.({ block: 'center' }); toast(n === 1 ? 'Falta corregir un campo: está marcado en el formulario.' : `Falta corregir ${n} campos: están marcados en el formulario.`, true, 6000); }
  return !primero;
}
// D11: cada etiqueta queda unida a su campo y el diálogo toma el nombre de su título
function etiquetar(root, pre) {
  let n = 0;
  for (const l of root.querySelectorAll('label:not([for])')) {
    let c = l.nextElementSibling; if (c && /^(DIV|SPAN)$/.test(c.tagName)) { const cs = c.querySelectorAll('input:not([type=hidden]):not([aria-hidden=true]),select:not([aria-hidden=true]),textarea'); c = cs.length === 1 ? cs[0] : null; }
    if (!c || !/^(INPUT|SELECT|TEXTAREA)$/.test(c.tagName) || c.type === 'hidden') continue;
    if (!c.id) c.id = pre + (++n); l.htmlFor = c.id;
  }
}
function renderModal(force) {
  const m = S.modal; if (!m) return; if ((m.form || m.sucio) && !force) return;   // un diálogo con algo escrito no se repinta solo: se perdería lo escrito
  const ae = document.activeElement; if (!force && ae && $('#md').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
  const sel = getSelection(); if (!force && sel && !sel.isCollapsed && $('#md').contains(sel.anchorNode)) return;   // hay un texto marcado, quizá para copiarlo
  let h = MODALS[m.k](m.id, m); if (h == null) { closeM(); return; }
  const pg = m.guia && proceso(m.guia);   // se llegó desde la guía: los pasos quedan a la vista, arriba del formulario
  if (pg) h = h.replace('</h2>', `</h2><details class="mas pasos-f" open><summary>Pasos de esta tarea</summary>${pasosHtml(pg)}</details>`);
  $('#md').innerHTML = '<button type="button" class="sec x no-print" data-a="close">Cerrar</button>' + h;
  etiquetar($('#md'), 'mc'); prepararFormularios($('#md')); const h2 = $('#md').querySelector('h2'); if (h2) { h2.id = 'md-t'; $('#md').setAttribute('aria-labelledby', 'md-t'); } else $('#md').removeAttribute('aria-labelledby');
  if (m.k === 'firma') iniciarFirma();
  formDinamico(); thumbs(); marcarDesplazables();
}

/* ---------- páginas públicas (sin sesión) ---------- */
function rutaPublica() {
  const h = location.hash;
  if (h.startsWith('#v=')) return { k: 'v', v: decodeURIComponent(h.slice(3)) };
  if (h.startsWith('#e=')) return { k: 'e', v: decodeURIComponent(h.slice(3)) };
  if (/^#[ic]=[\w-]+$/.test(h)) return { k: h[1], v: h.slice(3) };   // del correo: i, invitación; c, contraseña nueva
  if (h === '#resumen') return { k: 'r' };
  if (h === '#avance') return { k: 'a' };
  return null;
}
async function cargarPublica(r) {
  S.pub = { r, cargando: true }; draw();
  try {
    if (r.k === 'v') S.pub.data = await rpc('verificar_recibo', { p_codigo: r.v });
    if (r.k === 'r') S.pub.data = await rpc('resumen_publico', {});
    if (r.k === 'a') S.pub.data = await rpc('metas_publicas', {});
  } catch (e) { S.pub.err = errMsg(e); }
  S.pub.cargando = false; draw();
}
function publicaView() {
  const { r, data, err, cargando, hecho } = S.pub;
  if (cargando) return cargandoHtml();
  if (r.k === 'i' || r.k === 'c') return enlaceView(r, err);
  if (err) return `<div class="card narrow"><p>${esc(err)}</p></div>`;
  if (r.k === 'v') return data ? `<div class="card narrow"><h2>Recibo ${fol('R', data.folio)}</h2><p class="mut">${esc(data.iglesia)}</p><dl class="dl"><dt>Estado</dt><dd>${data.estado === 'vigente' ? tag('Vigente', 't-ok') : tag('Anulado', 't-pe')}</dd><dt>Fecha</dt><dd>${fdate(data.fecha)}</dd><dt>Concepto</dt><dd>${data.clase === 'cuota' ? 'Cuota ' + esc(data.periodo ? fmes(data.periodo) : '') : 'Aporte'} al fondo del templo</dd><dt>Monto</dt><dd class="tot">${clp(data.monto)}</dd><dt>Medio</dt><dd>${esc(MEDIOS[data.medio])}</dd><dt>Registrado</dt><dd>${fts(data.registrado_at)}</dd></dl><p class="small mut">Este recibo existe en el sistema de tesorería con los datos de arriba. Por privacidad no se muestra el nombre.</p></div>` : '<div class="card narrow"><h2>Recibo no encontrado</h2><p>El código no corresponde a ningún recibo. Revisa que esté bien escrito.</p></div>';
  if (r.k === 'e') return hecho ? (hecho.ok ? `<div class="card narrow"><h2>Gracias</h2><p>Quedó registrado que recibiste ${clp(hecho.monto)} de ${esc(hecho.iglesia)} el ${fdate(hecho.fecha)}.</p></div>` : '<div class="card narrow"><h2>Enlace no válido</h2><p>Este enlace ya se usó o no corresponde a una entrega pendiente.</p></div>')
    : `<div class="card narrow"><h2>Confirmar que recibiste el dinero</h2><p>Tesorería registró una entrega a tu nombre. Presiona el botón solo si ya recibiste el dinero.</p><button data-a="pub-confirmar" style="width:100%">Sí, lo recibí</button></div>`;
  if (r.k === 'a') { const ms = data?.metas || []; return `<h2>Metas${data?.iglesia && data.iglesia !== 'Mi iglesia' ? ' · ' + esc(data.iglesia) : ''}</h2>
    ${intro('Cuánto se ha pagado o reunido y cuánto falta. Se calcula desde los movimientos aprobados en la tesorería.')}
    ${ms.length ? metasBarra(ms.some(x => x.total != null && x.mostrar !== 'monto'), data.al, S.pub.sinRed) + `<div class="metas">${[...ms].sort((a, b) => !!a.cumplida - !!b.cumplida).map(x => metaCard(x)).join('')}</div>` : '<div class="empty">Aún no hay metas publicadas.</div>'}
    <p class="small"><a href="#inicio">Entrar a la tesorería</a></p>`; }
  if (r.k === 'r') { const ms = data?.meses || []; return `<h2>Resumen de tesorería · ${esc(data?.iglesia || '')}</h2><p class="mut">Cifras agregadas por fondo de cada mes cerrado y publicado. No incluye datos de personas.</p>${ms.length ? ms.map(m => resumenHTML(m.resumen, m.sello, m.cerrado_at)).join('') : '<div class="empty">Aún no hay meses publicados.</div>'}`; }
  return '';
}
function resumenHTML(r, sello, cerradoAt) {
  return `<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">${fmes(r.periodo)}</h3><div class="grid">${(r.fondos || []).map(f => `<div><b>${esc(f.fondo)}</b><dl class="dl"><dt>Saldo inicial</dt><dd>${sclp(f.inicial)}</dd><dt>Entradas</dt><dd style="color:var(--ok)">+${clp(f.entradas)}</dd><dt>Salidas</dt><dd style="color:var(--alerta)">−${clp(f.salidas)}</dd><dt>Saldo final</dt><dd><b>${sclp(f.final)}</b></dd></dl>${(f.conceptos || []).length ? `<table class="conc"><tbody>${f.conceptos.map(c => `<tr><td>${esc(c.concepto)}</td><td class="n">${sclp(c.total)}</td></tr>`).join('')}</tbody></table>` : ''}</div>`).join('')}</div>
  ${(r.obligaciones || []).length ? `<h3>Deudas</h3>${r.obligaciones.map(o => `<p>${esc(o.nombre)}: saldo ${clp(o.saldo)} de ${clp(o.monto)} (${Math.round((1 - o.saldo / o.monto) * 100)}% pagado)</p><div class="bar" style="width:${Math.max(0, Math.min(100, (1 - o.saldo / o.monto) * 100))}%"></div>`).join('')}` : ''}
  ${sello ? `<p class="small mut sello">Sello del cierre${cerradoAt ? ' (' + fts(cerradoAt) + ')' : ''}: <code>${esc(sello)}</code></p>` : ''}</div>`;
}

/* ---------- acceso ---------- */
// Lo que abre el enlace del correo. El enlace sirve una vez, así que no se usa al abrir la página sino al tocar el botón:
// algunos correos (Hotmail, Outlook) abren los enlaces solos para revisarlos, y lo gastarían antes que la persona.
function enlaceView(r, err) {
  const inv = r.k === 'i';
  if (err) return `<div class="card narrow"><h2>Este enlace ya no sirve</h2><p role="alert">${esc(err)}</p><p>${inv ? 'Los enlaces vencen y se usan una sola vez. Pide otro aquí mismo, con tu correo.' : 'Los enlaces vencen y se usan una sola vez. Pide otro con tu correo.'}</p><button data-a="enlace-otro" style="width:100%">Pedir otro enlace</button></div>`;
  return `<div class="card narrow"><h2>${inv ? 'Te invitaron a la tesorería' : 'Cambiar tu contraseña'}</h2><p>${inv ? 'Vas a crear tu contraseña y después leerás cómo se usan tus datos.' : 'Vas a elegir una contraseña nueva para tu usuario.'}</p><button data-a="enlace-usar" style="width:100%">${inv ? 'Activar mi usuario' : 'Continuar'}</button><p class="small mut" style="margin:12px 0 0">Si no esperabas este correo, cierra esta página: no cambia nada.</p></div>`;
}
// Quien llegó desde el correo todavía debe elegir su contraseña: se recuerda en esta pestaña, por si la recarga antes de guardarla.
const DEBE_CLAVE = 'tes-debe-clave';
const debeClave = v => { try { if (v === undefined) return sessionStorage.getItem(DEBE_CLAVE); if (v) sessionStorage.setItem(DEBE_CLAVE, v); else sessionStorage.removeItem(DEBE_CLAVE); } catch { } return v || null; };
function authView() {
  if (S.recovery) return `<div class="card narrow"><h2>${debeClave() === 'i' ? 'Crea tu contraseña' : 'Nueva contraseña'}</h2><form data-f="newpass"><label for="np">Contraseña nueva</label><input id="np" name="p" type="password" minlength="10" maxlength="72" required autocomplete="new-password" aria-describedby="np-ay"><p class="small mut" id="np-ay">Al menos 10 caracteres. Una frase de varias palabras es más segura y más fácil de recordar.</p><button style="margin-top:14px">Guardar contraseña</button></form></div>`;
  const reset = S.authMode === 'reset';
  return `<div class="card narrow ingreso"><picture><source srcset="marca/logo-horizontal-blanco.png" media="(prefers-color-scheme: dark)"><img class="logo-ingreso" src="marca/logo-horizontal-negro.png" width="797" height="246" alt="${esc(IGLESIA || S.cfg.iglesia || 'Logo de la iglesia')}"></picture>
  ${S.avisoSalida ? `<p class="note" role="status">${esc(S.avisoSalida)}</p>` : ''}<h2>${reset ? 'Recuperar contraseña' : 'Entrar a la tesorería'}</h2>
  <form data-f="auth" data-id="${reset ? 'reset' : 'in'}"><label for="ae">Correo</label><input id="ae" name="e" type="email" required autocomplete="username">
  ${reset ? '<p class="small mut">Te llegará un enlace para elegir una contraseña nueva. Revisa también el correo no deseado. Si no llega, avisa al administrador.</p>' : '<label for="ap">Contraseña</label><input id="ap" name="p" type="password" minlength="6" required autocomplete="current-password">'}
  <button style="margin-top:16px;width:100%">${reset ? 'Enviar enlace' : 'Entrar'}</button></form>
  <p class="small" style="margin:12px 0 0">${reset ? '<button class="lnk" data-a="authmode" data-id="in">Volver a entrar</button>' : '<button class="lnk" data-a="authmode" data-id="reset">Olvidé mi contraseña</button>'}</p>
  <p class="small mut">Cada persona tiene su propio usuario; no se comparten cuentas. Si aún no tienes uno, pídelo al administrador.</p>
  <p class="small publicas">Sin entrar puedes ver: <a href="#resumen">el resumen publicado</a> y <a href="#avance">el avance de las metas</a>.</p>
  ${PORTAL_URL ? `<p class="small"><a href="${esc(PORTAL_URL)}" rel="noopener">Volver al sitio de la iglesia</a></p>` : ''}</div>`;
}
function mfaView() {
  return `<div class="card narrow"><h2>Segundo factor</h2><p>Escribe el código de 6 dígitos de tu aplicación de autenticación.</p><form data-f="mfa"><label for="mc">Código</label><input id="mc" name="c" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" title="Escribe los 6 dígitos del código." required><button style="margin-top:14px;width:100%">Verificar</button></form></div>`;
}
function gateView() {
  const e = S.session.user.email;
  if (!S.cfg.inicializado) return `<div class="card narrow"><h2>Configurar la tesorería</h2><p>Eres la primera persona en entrar: quedarás como administrador técnico y comisión revisora.</p><p class="small mut">El rol de tesorero se asigna después, en Personas, a quien asuma la tesorería. Nadie puede darse roles a sí mismo.</p><form data-f="init"><label for="in">Tu nombre completo</label><input id="in" name="n" required><button style="margin-top:14px">Comenzar</button></form></div>`;
  return `<div class="card narrow"><h2>Tu cuenta aún no está habilitada</h2><p>Entraste como <b>${esc(e)}</b>. Pide al administrador que te agregue en Personas con este mismo correo y te asigne un rol. Luego presiona el botón.</p><button class="sec" data-a="recargar">Ya me agregaron</button></div>`;
}

// En la ficha: qué respondió la persona en la app (solo si tiene usuario). Un «no» o un retiro se marcan para que tesorería actúe.
function respuestaAviso(p) {
  if (p.tipo !== 'persona' || !p.user_id || !Array.isArray(S.consents)) return '';
  const u = ultimaRespuesta(p.id), q = u ? fts(u.created_at) : '';
  const t = !u ? 'Aún no responde (se le pedirá al entrar)' : u.decision === 'acepta' ? `${tag('Aceptó', 't-ok')} el ${esc(q)} · aviso ${esc(u.version)}`
    : u.decision === 'rechaza' ? `${tag('No aceptó', 't-pe')} el ${esc(q)}. Habla con la persona: si lo mantiene, usa «Retirar datos».`
    : `${tag('Retiró su autorización', 't-pe')} el ${esc(q)}. Habla con la persona y usa «Retirar datos».`;
  return `<dt>Aviso de datos en la app</dt><dd>${t}</dd>`;
}
// Enlaces al texto oficial de las leyes; se abren en otra pestaña, sin entregar a bcn.cl la dirección de la app.
const enlaceLey = ([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)}<span class="sr"> (se abre en otra pestaña)</span></a>`;
function leyesAviso() {
  const [l1, l2] = AVISO_DATOS.leyes;
  return `<p class="small aviso-leyes">Lee el texto oficial de la ${enlaceLey(l1)} y de su reforma, la ${enlaceLey(l2)}, en la Biblioteca del Congreso Nacional.</p>`;
}
function detalleAviso() {
  return `<details class="aviso-det"><summary>Leer el aviso completo</summary>${AVISO_DATOS.detalle.map(([t, x]) => `<h3>${esc(t)}</h3><p>${esc(x)}</p>`).join('')}
  <p class="small mut">Aviso de datos, versión ${esc(AVISO_DATOS.version)}.</p></details>`;
}
function consentView() {
  const p = me(), u = ultimaRespuesta(p.id), iglesia = S.cfg.iglesia && S.cfg.iglesia !== 'Mi iglesia' ? S.cfg.iglesia : 'la iglesia';
  const antes = u && u.version === AVISO_DATOS.version && u.decision === 'rechaza' ? `<p class="note">El ${esc(fts(u.created_at))} respondiste que no aceptas. Sin aceptar no puedes usar tu cuenta. Si cambiaste de opinión, acepta ahora; si quieres que borremos tus datos, habla con tesorería.</p>`
    : u && u.decision === 'retira' ? `<p class="note">Retiraste tu autorización. Tesorería lo ve y hablará contigo para retirar tus datos. Si fue un error, puedes aceptar de nuevo.</p>`
    : u && u.decision === 'acepta' ? `<p class="note">El aviso cambió desde que lo aceptaste. Léelo y responde de nuevo.</p>` : '';
  return `<div class="card narrow aviso"><h2>Tus datos en la tesorería</h2><p>Hola, ${esc(nombrePila(p))}. Antes de seguir, lee cómo ${esc(iglesia)} usa tus datos en esta app.</p>${antes}
  <ul class="aviso-l">${AVISO_DATOS.resumen.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${leyesAviso()}${detalleAviso()}
  <div id="aviso-bot" class="row">${S.avisoNo ? `<p style="flex-basis:100%;margin:0"><b>¿Seguro?</b> Sin aceptar no podrás usar tu cuenta. Quedará registrado y tesorería lo verá.</p>
    <button class="sec" data-a="datos-no-si">Sí, no acepto</button><button data-a="datos-volver">Volver</button>`
    : `<button data-a="datos-acepto">Acepto</button><button class="sec" data-a="datos-no">No acepto</button>`}</div>
  <p class="small mut">Tu respuesta queda guardada con la fecha y la versión del aviso. Puedes retirar tu autorización cuando quieras desde «Mi cuenta».</p></div>`;
}

/* ---------- dibujo ---------- */
// Cada pantalla lleva un título principal (h1): el primer h2 de la vista se sube de nivel. Sus formularios quedan preparados para validar.
// Si la vista no tiene más h2, sus subtítulos (h3) pasan a h2 con la misma apariencia, para que los niveles no se salten.
// Los títulos de una pantalla: su <h2> pasa a ser el <h1> de la página y, si no queda otro <h2>, los <h3> suben un nivel para no saltarse uno.
const subirH3 = h => h.replace(/<h3(\s[^>]*)?>/g, (m, a = '') => /class="/.test(a) ? `<h2${a.replace('class="', 'class="h3 ')}>` : `<h2 class="h3"${a}>`).replace(/<\/h3>/g, '</h2>');
let h3Suben = false;   // si en la pantalla que está a la vista los <h3> subieron: lo que se repinte después dentro de ella debe hacer lo mismo
function pintar(html) {
  let h = html.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/, '<h1$1>$2</h1>');
  h3Suben = h !== html && !/<h2[\s>]/.test(h);
  if (h3Suben) h = subirH3(h);
  const v = $('#view'), escrito = guardarEscrito(v); v.innerHTML = h; devolverEscrito(v, escrito); etiquetar(v, 'vc'); prepararFormularios(v); marcarDesplazables();
}
// Lo que la persona escribió en un formulario de la pantalla y aún no guarda no se pierde cuando la pantalla se repinta.
// Pasa, por ejemplo, al volver a la pestaña: Supabase renueva la sesión y la app trae los datos de nuevo.
// Solo se recuerda un formulario tocado (data-escrito) y nunca una contraseña ni un archivo.
const recordable = el => el.name && !['hidden', 'file', 'password', 'submit', 'button'].includes(el.type) && !/^(BUTTON|FIELDSET|OUTPUT)$/.test(el.tagName);
const claveForm = f => f.dataset.f + '|' + (f.dataset.id || '');
function guardarEscrito(v) {
  return [...v.querySelectorAll('form[data-f][data-escrito]')].map(f => ({ k: claveForm(f),
    vals: [...f.elements].filter(recordable).map(el => [el.name, el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value]) }));
}
function devolverEscrito(v, escrito) {
  const usados = new Set();
  for (const { k, vals } of escrito) {
    const f = [...v.querySelectorAll('form[data-f]')].find(x => !usados.has(x) && claveForm(x) === k); if (!f) continue;
    usados.add(f); f.dataset.escrito = '1';
    const els = [...f.elements].filter(recordable), vistos = new Map();
    for (const [n, val] of vals) {
      const i = vistos.get(n) || 0; vistos.set(n, i + 1);
      const el = els.filter(e => e.name === n)[i]; if (!el) continue;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = val; else el.value = val;
    }
  }
}
const marcarEscrito = t => { const f = t?.closest?.('#view form[data-f]'); if (f) f.dataset.escrito = '1'; };
// Una tabla que no cabe se desliza hacia el lado. Para que también se pueda con el teclado, la zona que se desliza recibe el foco
// (solo cuando de verdad hay algo que deslizar: así no se agrega una parada de teclado en cada tabla).
function marcarDesplazables() {
  for (const z of document.querySelectorAll('.scroll')) {
    if (z.scrollWidth > z.clientWidth + 1) { z.tabIndex = 0; z.setAttribute('role', 'region'); z.setAttribute('aria-label', 'Tabla ancha: se desliza hacia el lado'); }
    else if (z.hasAttribute('tabindex')) { z.removeAttribute('tabindex'); z.removeAttribute('role'); z.removeAttribute('aria-label'); }
  }
}
let reajuste = 0;
addEventListener('resize', () => { clearTimeout(reajuste); reajuste = setTimeout(marcarDesplazables, 150); });
function avisos() {
  const adm = has('admin');
  return (avisoInactividad ? `<div class="netbar" role="alert">La sesión se cerrará en menos de dos minutos por inactividad. <button class="lnk" data-a="seguir">Seguir conectado</button></div>` : '')
    + (S.traslado ? `<div class="netbar err" role="status">Esta app se cambió a <strong>${esc(new URL(PRINCIPAL).host)}</strong>. En este teléfono quedan ${S.traslado} registro(s) sin enviar o por resolver: ${S.session ? 'envíalos o resuélvelos aquí antes de pasar' : 'entra con tu cuenta aquí para enviarlos antes de pasar'}. <button class="lnk" data-a="traslado-ir">Ir igual a la nueva dirección</button></div>` : '')
    + (S.esquemaAtras ? `<div class="netbar err">La base de datos está en una versión anterior a la de esta app. ${adm ? 'Vuelve a ejecutar supabase/schema.sql en el editor SQL de Supabase: no borra datos.' : 'Avisa al administrador.'}</div>` : '');
}
function draw() {
  const p = me(), logged = !!S.session;
  if (recorridoActivo() && (!logged || !p)) cerrarRecorrido(false);
  $('#brand-i').textContent = S.cfg.iglesia && S.cfg.iglesia !== 'Mi iglesia' ? S.cfg.iglesia : IGLESIA;
  document.title = 'Tesorería' + (S.cfg.iglesia ? ' · ' + S.cfg.iglesia : '');
  $('#who').textContent = p ? nombrePila(p) : logged ? S.session.user.email : '';
  $('#who').title = p ? p.nombre + ' · ' + p.roles.map(r => ROLES[r]).join(', ') : '';
  $('#salir').hidden = !logged;
  $('#ayuda').hidden = !logged || !p || !!S.pub || !!S.recovery || debeConsentir(p);
  if (S.traslado && !pendientesAqui()) { S.traslado = 0; setTimeout(trasladar, 0); }
  const q = cola().length;
  const rz = rechazados().length;
  $('#net').innerHTML = avisos() + (rz ? `<div class="netbar err">${rz} registro(s) guardado(s) sin señal fueron rechazados al enviarlos y no quedaron en la tesorería. <button class="lnk" data-a="m" data-id="rechazados">Ver y resolver</button></div>` : '') + (S.offline || q ? `<div class="netbar">${S.offline ? 'Sin conexión. ' : ''}${q ? `${q} registro(s) guardado(s) en este teléfono, se enviarán al volver la señal. <button class="lnk" data-a="sync">Enviar ahora</button>` : 'Puedes registrar ofrendas y recibos; se enviarán después.'}</div>` : '');
  document.body.classList.toggle('fuera', !logged || !!S.pub);
  document.body.classList.toggle('entrada', !logged && !S.pub);   // la pantalla de entrada muestra solo el formulario, sin la barra de arriba
  if (S.pub) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(publicaView()); return; }
  // Quien tiene segundo factor lo escribe antes de cambiar su contraseña: sin él, el servidor no acepta el cambio.
  if (logged && S.recovery && S.mfa === 'verificar') { S.authPintado = null; $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; if (!$('#view form[data-f=mfa]')) pintar(mfaView()); return; }
  if (!logged || S.recovery) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; if (!$('#view form[data-f=auth]') || S.authPintado !== (S.recovery ? 'r' : S.authMode || 'in') + (S.avisoSalida || '')) { pintar(authView()); S.authPintado = (S.recovery ? 'r' : S.authMode || 'in') + (S.avisoSalida || ''); } return; }
  S.authPintado = null;
  if (S.mfa === 'verificar') { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(mfaView()); return; }
  if (!S.loaded) { if (!$('#view .cargando')) $('#view').innerHTML = cargandoHtml('Cargando la tesorería…'); return; }
  if (!p) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(gateView()); return; }
  if (debeConsentir(p)) { if (recorridoActivo()) cerrarRecorrido(false); $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(consentView()); return; }
  const v = view();
  $('#hero').innerHTML = v === 'inicio' && veTes() && S.fondos.length ? S.fondos.filter(f => f.activo).map((f, i) => { const v = saldo(a => a.fondo === f.id), cifras = String(Math.abs(Math.round(v))).length;   // una cifra muy larga se achica para no salirse en un teléfono angosto
    return `<a href="#saldos" class="hk"><small>Saldo ${esc(f.nombre)}</small><div class="${i ? 's' : 'big'}${cifras > 12 ? ' xl' : cifras > 9 ? ' l' : ''}">${sclp(v)}</div></a>`; }).join('') : '';
  const nv = navHtml(v); $('#nav').innerHTML = nv.nav; $('#sub').innerHTML = nv.sub;
  // D3: la pestaña activa siempre a la vista
  for (const n of [$('#nav'), $('#sub')]) { const on = n.querySelector('.on'); if (on && n.scrollWidth > n.clientWidth) n.scrollLeft = Math.max(0, on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2); }
  const a = document.activeElement, aid = a?.id, ss = a?.selectionStart;
  pintar(acompana(v) + V[v]());
  if (aid && !$('#md').contains(a)) { const n = document.getElementById(aid) || document.getElementById(aid.replace(/-[bt]$/, '')); if (n && n !== a) { n.focus(); try { if (ss != null) n.setSelectionRange(ss, ss); } catch { } } }
  if (S.modal) renderModal();
  if (V[v].after) V[v].after();
}
const nAprobar = () => S.movs.filter(m => m.estado === 'por_aprobar').length + S.anuls.filter(a => a.estado === 'solicitada').length;

const V = {};

/* ----- inicio ----- */
// D6: quien solo cuenta ofrendas ve dos acciones: contar y confirmar el conteo de otra persona
function inicioContador() {
  const p = me(), mios = S.conteos.filter(c => c.contador1_id === p.id).slice(0, 5);
  const porConf = S.conteos.filter(c => c.estado === 'por_confirmar' && c.contador1_id !== p.id), arq = S.arqueos.filter(a => a.estado === 'por_confirmar' && a.persona1_id !== p.id);
  return `<div class="row sp" style="margin-bottom:14px"><h2 style="margin:0">Hola, ${esc(nombrePila(p))}</h2><span class="small mut">Hoy ${fdate(hoy())}</span></div>
  ${bienvenida()}
  <div class="acts"><button class="big-act" data-a="m" data-id="conteo-nuevo">${ico('ofrendas')}Contar ofrenda</button></div>
  <section data-t="esperan"><h3>Conteos que esperan tu confirmación</h3>
  ${porConf.length ? porConf.map(c => `<div class="card row sp"><div><b>${esc(c.reunion)}</b> · ${fdate(c.fecha)}<div class="small mut">Contó ${esc(pname(c.contador1_id))}. Cuenta tú el dinero sin mirar su registro y anota lo que te dé.</div></div><button data-a="m" data-id="conteo:${esc(c.id)}">Confirmar mi conteo</button></div>`).join('') : '<div class="empty">No hay conteos esperando a un segundo contador.</div>'}</section>
  ${arq.length ? `<h3>Arqueos que esperan una segunda firma</h3>${arq.map(a => `<div class="card row sp"><div><b>${esc(cname(a.custodia_id))}</b> · ${fdate(a.fecha)} · contado ${clp(a.contado)}<div class="small mut">Registró ${esc(pname(a.persona1_id))}. Firma solo si estuviste en el conteo.</div></div><button class="sec" data-a="arqueo-ok" data-id="${esc(a.id)}">Confirmar como segunda persona</button></div>`).join('')}` : ''}
  <h3>Tus últimos conteos</h3>${lista('mis-conteos', mios, { que: 'tus conteos', pinta: fs => tbl(['Folio', 'Fecha', 'Reunión', 'Estado'], fs.map(c => ({ attrs: `class="clk" data-a="m" data-id="conteo:${esc(c.id)}"`, cells: [fol('C', c.folio), fdate(c.fecha), esc(c.reunion), est(c.estado)] })), 'Aún no registras conteos.') })}`;
}
// D12: lista de pasos para dejar el sistema listo; desaparece cuando todo está hecho
function pasosLista() {
  const act = S.personas.filter(x => x.activo && !x.anonimizado), con = r => act.filter(x => (x.roles || []).includes(r));
  const tes = con('tesorero'), apr = con('aprobador').filter(x => !tes.some(t => t.id === x.id));
  return [
    [!!(S.cfg.iglesia && S.cfg.fecha_inicio), 'Datos de la iglesia y fecha de inicio del registro oficial', 'config'],
    [S.custodias.length > 0, 'Al menos una custodia (caja o cuenta bancaria)', 'config'],
    [tes.length > 0, 'Una persona con el rol de tesorero', 'personas'],
    [apr.length > 0, 'Un aprobador que no sea el tesorero', 'personas'],
    [con('contador').length >= 2, 'Dos contadores para las ofrendas', 'personas'],
    [!!S.cfg.historia_cerrada, 'Saldo de apertura e historia cargados y la carga cerrada por un aprobador', has('aprobador') ? 'aprobar' : 'config']];
}
// Lo que le falta al administrador para dejar lista la tesorería (vacío si no administra o si ya está todo)
const pasosFaltan = () => has('admin') ? pasosLista().filter(x => !x[0]) : [];
function pasosAdmin() {
  const l = pasosLista();
  if (l.every(x => x[0])) return '';
  return `<div class="card" data-t="listo" style="margin-bottom:16px"><h3 style="margin-top:0">Para dejar lista la tesorería</h3><p class="small mut" style="margin:0">${l.filter(x => x[0]).length} de ${l.length} pasos hechos.</p><ul class="pasos">${l.map(([ok, t, h]) => `<li><span class="${ok ? 'ok' : 'no'}" aria-hidden="true">${ok ? '✓' : '○'}</span><span>${ok ? esc(t) : `<a href="#${h}">${esc(t)}</a>`}<span class="sr">${ok ? ' (hecho)' : ' (pendiente)'}</span></span></li>`).join('')}</ul></div>`;
}
V.inicio = () => {
  if (soloConteo()) return inicioContador();
  const p = me(), mo = hoy().slice(0, 7), lim = addDays(hoy(), 7);
  const sinResp = S.movs.filter(m => cuenta(m) && ['ingreso', 'egreso'].includes(m.tipo) && !m.con_respaldo && !m.justificacion);
  const porConf = S.conteos.filter(c => c.estado === 'por_confirmar'), porRecibir = S.conteos.filter(c => c.estado === 'confirmado');
  const entregas = S.movs.filter(m => cuenta(m) && m.entrega_estado === 'por_confirmar');
  const venc = S.cuotas.filter(c => c.pagado < c.monto && c.vencimiento <= lim);
  const obsA = S.obs.filter(o => o.estado !== 'aclarada'), arq = S.arqueos.filter(a => a.estado === 'por_confirmar');
  const mesesAbiertos = []; const ini = S.cfg.fecha_inicio?.slice(0, 7);
  if (ini) for (let m = mo; m >= ini && mesesAbiertos.length < 4; m = mesAnt(m)) if (m < mo && !cerrado(m + '-01')) mesesAbiertos.push(m);
  const li = (n, t, h) => `<li class="${n ? '' : 'zero'}"><a href="#${h}" style="color:inherit">${t}</a><b>${n}</b></li>`;
  // El mes anterior se cierra dentro de los días que fijó el directorio (Configuración). Pasado ese día, se avisa aquí.
  const plazoCierre = m => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)); return addDays(d.toISOString().slice(0, 10), (+S.cfg.dias_gracia_cierre || 0) - 1); };
  const atrasados = mesesAbiertos.filter(m => hoy() > plazoCierre(m)).reverse();
  const metasAct = (S.metas || []).filter(x => x.activa !== false).sort((a, b) => !!a.cumplida - !!b.cumplida);
  const acc = [
    has('contador') && `<button class="big-act" data-a="m" data-id="conteo-nuevo">${ico('ofrendas')}Contar ofrenda</button>`,
    has('receptor', 'tesorero') && `<button class="big-act" data-a="m" data-id="recibo-nuevo">${ico('recibos')}Emitir recibo</button>`,
    has('tesorero', 'secretario') && `<button class="big-act sec" data-a="m" data-id="mov-nuevo">${ico('movimiento')}Registrar movimiento</button>`,
    has('aprobador') && nAprobar() && `<a class="big-act warn" href="#aprobar">${ico('aprobar')}Por aprobar (${nAprobar()})</a>`].filter(Boolean).join('');
  const pasos = has('admin') ? pasosAdmin() : null;
  // Lo que espera a esta persona según su rol, de lo más urgente a lo menos. Cada línea lleva a la pantalla y ofrece el paso a paso.
  const confOtros = porConf.filter(c => c.contador1_id !== p.id), arqOtros = arq.filter(a => a.persona1_id !== p.id);
  const porCerrar = S.cierres.filter(c => c.estado === 'preparado' && c.preparado_por !== p.id);
  const n = (k, uno, varios) => k === 1 ? uno : `${k} ${varios}`;
  const faltan = pasosFaltan();
  const toca = [
    faltan.length && [`Deja lista la tesorería: ${faltan.length === 1 ? 'falta un paso' : `faltan ${faltan.length} pasos`}`, faltan[0][2], 'puesta-en-marcha'],
    has('contador') && confOtros.length && [`Confirma ${n(confOtros.length, 'el conteo', 'conteos')} que registró otra persona`, 'ofrendas', 'confirmar-conteo'],
    has('tesorero') && porRecibir.length && [`Recibe ${n(porRecibir.length, 'la ofrenda ya contada', 'ofrendas ya contadas')}`, 'ofrendas', 'recibir-conteo'],
    has('aprobador') && nAprobar() && [`Revisa ${n(nAprobar(), 'la solicitud que espera', 'solicitudes que esperan')} tu aprobación`, 'aprobar', 'aprobar'],
    has('aprobador') && porCerrar.length && [`Cierra ${porCerrar.map(c => fmes(c.periodo)).join(' y ')}: tesorería ya lo preparó`, 'cierre', 'cerrar-mes'],
    has('tesorero') && venc.length && [`Paga ${n(venc.length, 'la cuota', 'cuotas')} que vence${venc.length === 1 ? '' : 'n'} en estos días`, 'obligaciones', 'pagar-cuota'],
    has('tesorero', 'secretario') && sinResp.length && [`Adjunta el comprobante de ${n(sinResp.length, 'un movimiento', 'movimientos')}`, 'libro', 'registrar-gasto'],
    has('tesorero') && mesesAbiertos.length && [`Prepara el cierre de ${fmes(mesesAbiertos[mesesAbiertos.length - 1])}`, 'cierre', 'cerrar-mes'],
    arqOtros.length && [`Firma ${n(arqOtros.length, 'el arqueo', 'arqueos')} como segunda persona, si estuviste en el conteo`, 'saldos', 'arqueo'],
    has('tesorero', 'secretario', 'receptor', 'aprobador') && obsA.length && [`Responde ${n(obsA.length, 'la observación', 'observaciones')} de la comisión revisora`, 'revision', null]
  ].filter(Boolean);
  const nombreVista = Object.fromEntries(VIEWS());
  const pend = [[porConf.length, 'Conteos esperando al segundo contador', 'ofrendas'], [porRecibir.length, 'Conteos por recibir (tesorero)', 'ofrendas'],
    [sinResp.length, 'Movimientos sin comprobante', 'libro'], [S.movs.filter(m => m.estado === 'por_aprobar').length, 'Movimientos por aprobar', has('aprobador') ? 'aprobar' : 'libro'],
    [entregas.length, 'Entregas sin confirmar por quien recibe', 'libro'], [S.anuls.filter(a => a.estado === 'solicitada').length, 'Anulaciones por resolver', has('aprobador') ? 'aprobar' : 'libro'],
    [arq.length, 'Arqueos sin segunda firma', 'saldos'], [obsA.length, 'Observaciones de la comisión abiertas', 'revision'],
    [mesesAbiertos.length, 'Meses terminados sin cerrar' + (mesesAbiertos.length ? ': ' + mesesAbiertos.map(fmes).join(', ') : ''), 'cierre']];
  const tocaHtml = `<section class="card toca" aria-labelledby="toca-t"><h3 id="toca-t" style="margin-top:0">Lo que te toca ahora</h3>${toca.length
    ? `<ul class="toca-l">${toca.slice(0, 5).map(([t, v, pr]) => `<li><span>${esc(t)}</span><span class="row">${nombreVista[v] ? `<button type="button" class="sec" data-a="ir" data-id="${v}">${ico(v)}Ir a ${esc(nombreVista[v])}</button>` : ''}${pr ? `<button type="button" class="lnk" data-a="guia" data-id="${pr}">¿Cómo se hace?</button>` : ''}</span></li>`).join('')}</ul>`
    : `<p style="margin:0">Estás al día: no hay nada esperándote. <button type="button" class="lnk" data-a="ir" data-id="guia">Ver mi guía</button></p>`}</section>`;
  return `<div class="row sp" style="margin-bottom:14px"><h2 style="margin:0">Hola, ${esc(nombrePila(p))}</h2><span class="small mut">Hoy ${fdate(hoy())}, hora de Chile</span></div>
  ${bienvenida()}
  ${pasos ? pasos : !S.cfg.fecha_inicio ? `<div class="note">Falta la fecha de inicio del registro oficial. Pídesela al administrador.</div>` : ''}
  ${!pasos && !S.custodias.length && S.cfg.fecha_inicio ? `<div class="note">Falta registrar al menos una custodia (caja o cuenta). Pídesela al administrador.</div>` : ''}
  ${acc ? `<div class="acts">${acc}</div>` : ''}
  ${tocaHtml}
  ${atrasados.length ? `<div class="note"><b>${atrasados.length === 1 ? 'Hay un cierre atrasado' : 'Hay cierres atrasados'}.</b> ${atrasados.map(m => `${fmes(m)} debía cerrarse a más tardar el ${fdate(plazoCierre(m))}`).join('; ')}. <a href="#cierre">Ir al cierre mensual</a></div>` : ''}
  ${venc.length ? `<div class="note"><b>Avisos de vencimiento</b>${venc.map(c => `<div>${esc(c.obligacion)} · cuota ${c.numero} de ${clp(c.monto)} ${c.vencimiento < hoy() ? '<b>vencida</b> el' : 'vence el'} ${fdate(c.vencimiento)}${c.pagado ? ` (pagado ${clp(c.pagado)})` : ''}</div>`).join('')}</div>` : ''}
  <div class="grid"><div class="card"><h3 style="margin-top:0">Pendientes</h3>${pend.some(x => x[0]) ? `<ul class="pend">${pend.map(x => li(...x)).join('')}</ul>`
    : '<p class="mut" style="margin:0">Nada pendiente. Aquí aparece lo que espera por alguien: conteos, comprobantes, aprobaciones y cierres.</p>'}</div>
  <div class="card"><h3 style="margin-top:0">Dónde está el dinero</h3>${tbl(['Custodia', '$Saldo'], S.custodias.map(c => ({ cells: [esc(c.nombre) + ` <span class="small mut">${esc(CUSTODIA_T[c.tipo])}</span>`, sclp(saldo(a => a.cust === c.id))] })), 'Aún no hay cajas ni cuentas (custodias).')}
  <p class="small mut">Saldos calculados desde los movimientos. <a href="#saldos">Ver la suma que forma cada saldo</a>.</p></div>
  ${metasAct.length ? `<div class="card"><div class="row sp"><h3 style="margin:0">Metas</h3><a class="small" href="#metas">Ver todas</a></div><ul class="metas-mini">${metasAct.slice(0, 4).map(x => `<li><div class="row sp"><span>${esc(x.nombre)}</span><b>${fpct(x.pct)}</b></div><div class="meta-bar chica${x.cumplida ? ' ok' : ''}"><progress max="100" value="${+x.pct || 0}" aria-label="Avance de ${esc(x.nombre)}">${fpct(x.pct)}</progress></div>${x.total != null ? `<div class="small mut">${x.cumplida ? 'Cumplida' : `${x.tipo === 'deuda' ? 'Falta pagar' : 'Falta reunir'} ${clp(x.falta)}`}</div>` : ''}</li>`).join('')}</ul></div>` : ''}</div>
  <h3>Últimos movimientos</h3>${movTable(S.movs.slice(0, 10))}`;
};

/* ----- guía: qué hace cada rol, paso a paso y palabras (el contenido está en guia.js) ----- */
const misRolesGuia = () => rolesDeGuia(me()?.roles);
const veVista = k => VIEWS().some(v => v[0] === k);
// La bienvenida se muestra una vez por persona y por conjunto de roles: si mañana recibe un rol nuevo, vuelve a aparecer.
const GK = 'tes-guia';
const firmaGuia = () => (me()?.id || '') + ':' + misRolesGuia().join(',');
const guiaVista = () => { if (S.guiaOk === firmaGuia()) return true; try { return localStorage.getItem(GK) === firmaGuia(); } catch { return false; } };
// El botón que lleva a hacer la tarea: solo si la persona tiene el rol y, cuando es una pantalla, si existe para ella.
function procAccion(p) {
  if (!p.accion || !puedeHacer(p, me()?.roles)) return '';
  const [t, id, txt] = p.accion;
  if (t === 'v' && !veVista(id)) return '';
  return `<button type="button" data-a="hacer" data-id="${esc(p.id)}">${esc(txt)}</button>`;   // abre el formulario o la pantalla, con los pasos a la vista
}
const pasosHtml = p => `<ol class="pasos-n">${p.pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
// Pasos de la tarea que se está haciendo, arriba de la pantalla donde se hace. Se ocultan con un botón.
function acompana(v) {
  const p = S.acomp && proceso(S.acomp); if (!p || p.accion?.[1] !== v) return '';
  return `<section class="card acomp" aria-label="Pasos de la tarea"><div class="row sp"><b>${ico('guia')}Estás haciendo: ${esc(p.titulo)}</b><button type="button" class="lnk" data-a="acomp-fin">Ocultar los pasos</button></div>${pasosHtml(p)}</section>`;
}
// Recorrido de una pantalla: para qué sirve, su botón principal y dónde está la ayuda. La de entrada tiene el suyo.
function paradasDe(v) {
  if (v === VIEWS()[0][0]) return RECORRIDO_INICIO;
  const b = VISTA_BOTON[v], sel = b && `#view [data-a="m"][data-id="${b[0]}"]`, boton = sel && $(sel);
  return [{ sel: '#view h1', titulo: Object.fromEntries(VIEWS())[v] || 'Esta pantalla', texto: VISTA_PARA[v] || '' },
    boton && { sel, titulo: `El botón «${boton.textContent.trim()}»`, texto: b[1] },
    { sel: '#sub', titulo: 'Las pantallas de esta sección', texto: 'Con estas pestañas pasas de una pantalla a otra dentro de la misma sección.' },
    RECORRIDO_INICIO[RECORRIDO_INICIO.length - 1]].filter(Boolean);
}
function procCuerpo(p) {
  const b = procAccion(p);
  return `<p class="small cuando"><b>Cuándo:</b> ${esc(p.cuando)}</p>
  ${pasosHtml(p)}
  ${p.nota ? `<p class="small">${esc(p.nota)}</p>` : ''}
  <p class="porque"><b>Por qué importa:</b> ${esc(p.porque)}</p>
  ${b ? `<div class="row">${b}</div>` : ''}`;
}
function procHtml(p, abierto) {
  const mio = puedeHacer(p, me()?.roles);
  return `<details class="proc" id="proc-${esc(p.id)}"${abierto ? ' open' : ''}><summary><span>${esc(p.titulo)}</span>${mio ? '' : `<span class="small mut">Lo hace: ${esc(p.roles.map(r => ROLES_GUIA[r].titulo).join(', '))}</span>`}</summary>${procCuerpo(p)}</details>`;
}
const palabrasHtml = ks => `<dl class="glos">${ks.filter(k => GLOSARIO[k]).map(k => `<div><dt>${esc(GLOSARIO[k][0])}</dt><dd>${esc(GLOSARIO[k][1])}</dd></div>`).join('')}</dl>`;
// Primera vez, o rol nuevo: quién eres aquí, qué haces y por dónde empezar. Se cierra con «Entendido» y no vuelve a salir.
function bienvenida() {
  if (!me() || guiaVista()) return '';
  // Quien administra y todavía no deja lista la tesorería parte por eso, aunque tenga además otro rol.
  const mios = misRolesGuia(), primero = pasosFaltan().length ? 'admin' : mios[0], roles = [primero, ...mios.filter(r => r !== primero)], g = ROLES_GUIA[primero];
  return `<section class="card bienvenida" aria-labelledby="bv-t"><h3 id="bv-t" style="margin-top:0">${ico('guia')}${roles.length > 1 ? 'Tus roles: ' : 'Tu rol: '}${esc(roles.map(r => ROLES_GUIA[r].titulo).join(', '))}</h3>
  <p style="margin:4px 0 12px">${esc(g.frase)} ¿Te muestro la pantalla? Toma un minuto.</p>
  <div class="row"><button type="button" data-a="recorrido">${ico('mostrar')}Mostrarme la pantalla</button><button type="button" class="sec" data-a="ir" data-id="guia">${ico('guia')}Ver mi guía</button><button type="button" class="lnk" data-a="guia-ok">Ahora no</button></div></section>`;
}
V.guia = () => {
  const mios = misRolesGuia(), rol = ROLES_GUIA[S.guiaRol] ? S.guiaRol : mios[0], g = ROLES_GUIA[rol], otros = ORDEN_ROLES.filter(r => !mios.includes(r));
  const chip = r => `<button type="button" class="chipr${r === rol ? ' on' : ''}" data-a="guia-rol" data-id="${r}" aria-pressed="${r === rol}">${esc(ROLES_GUIA[r].titulo)}</button>`;
  const procs = g.procesos.map(proceso).filter(Boolean);
  return `<h2>Guía</h2>
  ${intro('Qué te toca hacer, cómo se hace cada cosa y qué significa cada palabra.', ['La guía parte por tu rol. También puedes mirar los otros: ayuda a entender por qué cada tarea la hace una persona distinta.', 'En cualquier pantalla, el botón «Ayuda» de arriba muestra los pasos de lo que se hace ahí.'])}
  <div class="roles-g" role="group" aria-label="Elige un rol para ver su guía"><span class="small mut">${mios.length > 1 ? 'Tus roles' : 'Tu rol'}</span>${mios.map(chip).join('')}<span class="small mut">Otros roles</span>${otros.map(chip).join('')}</div>
  <section class="card rol-g" aria-labelledby="rol-t"><h3 id="rol-t" style="margin-top:0">${esc(g.titulo)}${mios.includes(rol) ? '' : ' <span class="small mut">(no es tu rol)</span>'}</h3>
  <p class="lead">${esc(g.frase)}</p>
  <ul class="prosa">${g.haces.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <p class="note regla"><b>La regla de oro.</b> ${esc(g.regla)}</p>
  ${g.ritmo.length ? `<dl class="ritmo">${g.ritmo.map(([c, q]) => `<div><dt>${esc(c)}</dt><dd>${esc(q)}</dd></div>`).join('')}</dl>` : ''}</section>
  <h3>Paso a paso</h3>
  ${procs.map((x, i) => procHtml(x, i === 0)).join('')}
  <h3>Palabras de la tesorería</h3>
  <p class="lead">En simple y por orden alfabético.</p>
  ${palabrasHtml(Object.keys(GLOSARIO).sort((a, b) => GLOSARIO[a][0].localeCompare(GLOSARIO[b][0], 'es')))}`;
};

/* ----- libro ----- */
function movTable(l) {
  return tbl(['Folio', 'Fecha', 'Fondo', 'Concepto', 'Estado', '$Monto'], l.map(m => ({ attrs: `class="clk" data-a="m" data-id="mov:${esc(m.id)}"`, cells: [
    fol('M', m.folio), fdate(m.fecha) + (m.tardio ? ' ' + tag('Tardío', 't-pe') : ''),
    esc(m.fondo) + (m.tipo === 'traspaso' ? ' → ' + esc(m.fondo_destino || m.fondo) : ''),
    `${esc(m.categoria || TIPOS[m.tipo])}<div class="small mut">${esc(m.glosa)}${m.persona ? ' · ' + esc(m.persona) : ''}</div>`,
    est(m.estado) + (cuenta(m) && ['ingreso', 'egreso'].includes(m.tipo) && !m.con_respaldo ? ' ' + tag(m.justificacion ? 'Justificado' : 'Sin comprobante', m.justificacion ? 't-gr' : 't-pe') : '') + (m.entrega_estado === 'por_confirmar' && cuenta(m) ? ' ' + tag('Entrega sin confirmar', 't-pe') : '') + (m.origen === 'importado' ? ' ' + tag('Importado', 't-gr') : ''),
    `<span style="color:${sign(m) > 0 ? 'var(--ok)' : sign(m) < 0 ? 'var(--alerta)' : 'inherit'};${m.estado === 'anulado' || m.estado === 'rechazado' ? 'text-decoration:line-through' : ''}">${m.tipo === 'traspaso' ? '⇄ ' + clp(m.monto) : sclp(sign(m))}</span>`] })), 'No hay movimientos.');
}
// Estados por los que se puede filtrar el libro: los del movimiento y tres avisos que salen de sus datos.
const ESTADOS_LIBRO = { vigente: 'Vigente', por_aprobar: 'Por aprobar', rechazado: 'Rechazado', anulado: 'Anulado', sinresp: 'Sin comprobante', entrega: 'Entrega sin confirmar', tardio: 'Registro tardío' };
V.libro = () => `<div class="row sp"><h2>Libro de movimientos</h2><div class="row">${has('tesorero', 'secretario') ? '<button data-a="m" data-id="mov-nuevo">Registrar movimiento</button>' : ''}</div></div>
  ${lista('libro', S.movs, { que: 'movimientos', buscar: 'Folio, glosa, persona', siempre: true, sinCoincidencias: 'Ningún movimiento coincide con la búsqueda y los filtros.',
    texto: m => [fol('M', m.folio), m.glosa, m.categoria, m.persona, m.registrado_por, m.custodia, m.folio_original].join(' '),
    filtros: [fMes(m => m.fecha, hoy().slice(0, 7)), fSel('fondo', 'Fondo', S.fondos.map(x => [x.id, x.nombre]), (m, v) => m.fondo_id === +v || m.fondo_destino_id === +v), fSel('tipo', 'Tipo', TIPOS, (m, v) => m.tipo === v),
      fSel('estado', 'Estado', ESTADOS_LIBRO, (m, v) => v === 'sinresp' ? cuenta(m) && ['ingreso', 'egreso'].includes(m.tipo) && !m.con_respaldo : v === 'tardio' ? !!m.tardio : v === 'entrega' ? m.entrega_estado === 'por_confirmar' && cuenta(m) : m.estado === v)],
    resumen: (l, e) => `<p class="small mut">${l.length === 1 ? '1 movimiento' : fnum(l.length) + ' movimientos'}${e.f.mes ? ' de ' + esc(fmes(e.f.mes)) : ''} · efecto neto ${sclp(l.filter(cuenta).reduce((t, m) => t + sign(m), 0))} (anulados y rechazados no suman)${e.f.mes ? ' · <button class="lnk" data-a="libro-todo">Ver todos los meses</button>' : ''}</p>`,
    pinta: fs => movTable(fs) })}`;

/* ----- ofrendas ----- */
V.ofrendas = () => `<div class="row sp"><h2>Ofrendas por culto</h2>${has('contador') ? '<button data-a="m" data-id="conteo-nuevo">Contar ofrenda</button>' : ''}</div>
  ${intro('Un registro por culto, también cuando no hubo ofrenda.', ['Cuentan dos personas y cada una anota su conteo con su propio usuario.', 'El tesorero confirma que recibió el dinero.', 'Un gasto pagado ese día con la ofrenda se registra aparte, como egreso.'])}
  ${lista('ofrendas', S.conteos, { que: 'conteos de ofrenda', buscar: 'Folio, reunión o destino', filtros: [fMes(c => c.fecha), fEstado()],
    texto: c => [fol('C', c.folio), c.reunion, DESTINOS[c.destino], c.destinatario_id ? pname(c.destinatario_id) : '', fdate(c.fecha)].join(' '),
    pinta: fs => tbl(['Folio', 'Fecha', 'Reunión', 'Destino', 'Estado', '$Efectivo', '$Transferencias'], fs.map(c => { const ciego = c.estado === 'por_confirmar' && c.contador1_id !== me().id; return { attrs: `class="clk" data-a="m" data-id="conteo:${esc(c.id)}"`, cells: [fol('C', c.folio), fdate(c.fecha) + (c.tardio ? ' ' + tag('Tardío', 't-pe') : ''), esc(c.reunion), esc(DESTINOS[c.destino]) + (c.destinatario_id ? '<div class="small mut">' + esc(pname(c.destinatario_id)) + '</div>' : ''), c.hubo_ofrenda ? est(c.estado) : est(c.estado) + ' ' + tag('Sin ofrenda', 't-gr'), ciego ? '•••' : clp(c.efectivo), ciego ? '•••' : clp(c.transferencias)] }; }), 'Aún no hay conteos.') })}`;

/* ----- recibos del templo ----- */
V.recibos = () => `<div class="row sp"><h2>Recibos del fondo del templo</h2>${has('receptor', 'tesorero') ? '<button data-a="m" data-id="recibo-nuevo">Emitir recibo</button>' : ''}</div>
  ${intro('Recibos de los aportes al fondo del templo. El folio lo asigna el sistema, sin saltos.', ['Un recibo se anula con un motivo y la aprobación de otra persona. El anulado sigue a la vista.', 'Estos datos los ven solo tesorería, los aprobadores y la comisión revisora.'])}
  ${lista('recibos', S.recibos, { que: 'recibos', buscar: 'Folio, persona o concepto', filtros: [fMes(r => r.fecha), fEstado()],
    texto: r => [fol('R', r.folio), pname(r.persona_id), r.clase === 'cuota' ? 'Cuota ' + fmes(r.periodo_cuota) : 'Aporte', MEDIOS[r.medio], fdate(r.fecha)].join(' '),
    pinta: fs => tbl(['Folio', 'Fecha', 'Persona', 'Concepto', 'Medio', 'Estado', '$Monto'], fs.map(r => ({ attrs: `class="clk" data-a="m" data-id="recibo:${esc(r.id)}"`, cells: [fol('R', r.folio), fdate(r.fecha) + (r.tardio ? ' ' + tag('Tardío', 't-pe') : ''), esc(pname(r.persona_id)), r.clase === 'cuota' ? 'Cuota ' + esc(fmes(r.periodo_cuota)) : 'Aporte', esc(MEDIOS[r.medio]) + (r.medio !== 'efectivo' && !adjDe('recibo', r.id).length && r.estado === 'vigente' ? ' ' + tag('Sin comprobante', 't-pe') : ''), est(r.estado), `<span style="${r.estado === 'anulado' ? 'text-decoration:line-through' : ''}">${clp(r.monto)}</span>`] })), 'Aún no hay recibos.') })}`;

/* ----- saldos y arqueo (A7) ----- */
V.saldos = () => {
  const h = S.saldoF, act = S.fondos.filter(f => f.activo), cus = S.custodias;
  const cel = (fid, cid) => { const v = saldo(a => (fid == null || a.fondo === fid) && (cid == null || a.cust === cid), h); return v ? `<button class="lnk" data-a="m" data-id="suma:${fid ?? ''}:${cid ?? ''}">${sclp(v)}</button>` : '<span class="mut">0</span>'; };
  return `<div class="row sp"><h2>Saldos y arqueo</h2><div class="row"><label for="sf" style="margin:0">Al</label><input type="date" id="sf" data-saldof="1" value="${esc(h)}" style="width:auto">${has('tesorero', 'secretario', 'aprobador') ? '<button data-a="m" data-id="arqueo-nuevo">Registrar arqueo</button>' : ''}</div></div>
  <p class="mut" style="margin-top:0">Cada saldo es la suma de sus movimientos. Toca una cifra para ver la suma completa y llegar a cada comprobante.</p>
  <div class="scroll"><table><thead><tr><th>Custodia</th>${act.map(f => `<th class="n">${esc(f.nombre)}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
  ${cus.map(c => `<tr><td>${esc(c.nombre)}<div class="small mut">${esc(CUSTODIA_T[c.tipo])}</div></td>${act.map(f => `<td class="n">${cel(f.id, c.id)}</td>`).join('')}<td class="n"><b>${cel(null, c.id)}</b></td></tr>`).join('')}
  ${asientos().some(a => a.cust == null) ? `<tr><td>Historia sin custodia</td>${act.map(f => `<td class="n">${sclp(saldo(a => a.fondo === f.id && a.cust == null, h))}</td>`).join('')}<td class="n">${sclp(saldo(a => a.cust == null, h))}</td></tr>` : ''}
  <tr><td><b>Total del fondo</b></td>${act.map(f => `<td class="n"><b>${cel(f.id, null)}</b></td>`).join('')}<td class="n"><b>${cel(null, null)}</b></td></tr></tbody></table></div>
  <h3>Arqueos</h3><p class="small mut">Una vez al mes dos personas cuentan el efectivo y anotan los saldos de las cuentas. La diferencia con el saldo calculado queda registrada.</p>
  ${lista('arqueos', S.arqueos, { que: 'arqueos', buscar: 'Folio, custodia o persona', texto: a => [fol('A', a.folio), cname(a.custodia_id), pname(a.persona1_id), a.persona2_id ? pname(a.persona2_id) : '', fdate(a.fecha)].join(' '),
    pinta: fs => tbl(['Folio', 'Fecha', 'Custodia', '$Contado', '$Calculado', '$Diferencia', 'Personas', 'Estado'], fs.map(a => ({ cells: [fol('A', a.folio), fdate(a.fecha), esc(cname(a.custodia_id)), clp(a.contado), sclp(a.saldo_calculado), `<b style="color:${a.diferencia ? 'var(--alerta)' : 'var(--ok)'}">${sclp(a.diferencia)}</b>`, esc(pname(a.persona1_id)) + (a.persona2_id ? ' y ' + esc(pname(a.persona2_id)) : ''),
    est(a.estado) + (a.estado === 'por_confirmar' && a.persona1_id !== me().id && has('tesorero', 'secretario', 'aprobador', 'revisor', 'contador') ? ` <button class="lnk" data-a="arqueo-ok" data-id="${esc(a.id)}">Confirmar como segunda persona</button>` : '') + (a.estado !== 'anulado' && has('tesorero', 'secretario') ? ` <button class="lnk" data-a="m" data-id="anular:arqueo:${esc(a.id)}">Anular</button>` : '')] })), 'Aún no hay arqueos.') })}`;
};

/* ----- por aprobar ----- */
V.aprobar = () => {
  const movs = S.movs.filter(m => m.estado === 'por_aprobar'), an = S.anuls.filter(a => a.estado === 'solicitada');
  return `<h2>Por aprobar</h2><p class="mut" style="margin-top:0">Quien registra no aprueba. Nadie aprueba un pago a sí mismo o a un familiar; en ese caso debe hacerlo otro aprobador, con el acuerdo adjunto. Lo que sale de la cuenta de la iglesia lo aprueba el presidente.</p>
  ${!S.cfg.historia_cerrada && S.movs.some(m => m.origen === 'importado' || m.origen === 'apertura') ? `<div class="card"><h3 style="margin-top:0">Carga inicial por revisar</h3><p>Hay ${S.movs.filter(m => m.origen === 'apertura').length} saldos de apertura y ${S.movs.filter(m => m.origen === 'importado').length} movimientos históricos cargados.</p><p class="small mut">Revisa los saldos contra el registro oficial y cierra la carga. La cierra un aprobador que no la haya cargado.</p><button class="warn" data-a="cerrar-historia">Revisar y cerrar la carga</button></div>` : ''}
  <h3>Movimientos (${movs.length})</h3>${lista('aprobar-movs', movs, { que: 'movimientos por aprobar', pinta: fs => movTable(fs) })}
  <h3>Solicitudes de anulación (${an.length})</h3>${lista('aprobar-anul', an, { que: 'solicitudes de anulación', pinta: fs => tbl(['Registro', 'Motivo', 'Pidió', 'Fecha', ''], fs.map(a => ({ cells: [anulRef(a), esc(a.motivo), esc(pname(a.solicitado_por)), fts(a.solicitado_at),
    a.solicitado_por === me().id ? '<span class="small mut">La debe resolver otra persona</span>' : `<div class="row"><button data-a="anul-ok" data-id="${esc(a.id)}">Aprobar anulación</button><button class="sec" data-a="m" data-id="anul-no:${esc(a.id)}">Rechazar</button></div>`] })), 'No hay solicitudes.') })}`;
};
function anulRef(a) {
  if (a.entidad === 'movimiento') { const m = S.movs.find(x => x.id === a.registro); return m ? `<button class="lnk" data-a="m" data-id="mov:${esc(m.id)}">${fol('M', m.folio)}</button> ${esc(m.glosa)} · ${clp(m.monto)}` : 'Movimiento'; }
  if (a.entidad === 'recibo') { const r = S.recibos.find(x => x.id === a.registro); return r ? `<button class="lnk" data-a="m" data-id="recibo:${esc(r.id)}">${fol('R', r.folio)}</button> ${clp(r.monto)}` : 'Recibo'; }
  if (a.entidad === 'conteo') { const c = S.conteos.find(x => x.id === a.registro); return c ? `<button class="lnk" data-a="m" data-id="conteo:${esc(c.id)}">${fol('C', c.folio)}</button> ${esc(c.reunion)} ${fdate(c.fecha)}` : 'Conteo'; }
  const q = S.arqueos.find(x => x.id === a.registro); return q ? `${fol('A', q.folio)} arqueo ${fdate(q.fecha)}` : 'Arqueo';
}

/* ----- cierre mensual ----- */
// Los meses que se pueden cerrar o consultar: desde el primero con algún registro hasta el mes en curso, del más nuevo al más antiguo.
const mesesCierre = () => {
  const actual = hoy().slice(0, 7); let ini = S.cierreP < actual ? S.cierreP : actual;
  for (const f of [S.cfg.fecha_inicio, ...S.cierres.map(c => c.periodo)]) if (f && String(f).slice(0, 7) < ini) ini = String(f).slice(0, 7);
  for (const m of S.movs) if (m.fecha && m.fecha.slice(0, 7) < ini) ini = m.fecha.slice(0, 7);
  return mesesEntre(ini, S.cierreP > actual ? S.cierreP : actual);
};
V.cierre = () => {
  const p = S.cierreP, c = S.cierres.find(x => x.periodo === p), pend = S.pend[p];
  const meses = mesesCierre().map(m => { const x = S.cierres.find(y => y.periodo === m); return [m, fmes(m) + (x ? ' · ' + (EST[x.estado] || [x.estado])[0].toLowerCase() : '')]; });
  const bloq = pend ? pend.filter(x => !x.justificacion) : null;
  return `<div class="row sp no-print"><h2>Cierre mensual</h2><select id="cp" aria-label="Mes del cierre" data-cierrep="1" style="width:auto">${opts(meses, p)}</select></div>
  <div class="only-print"><img src="marca/logo-horizontal-negro.png" alt="" width="180" height="58"><p class="h-imp">${esc(S.cfg.iglesia || '')} · Cierre de tesorería</p></div>
  <div class="card" style="margin-bottom:16px"><div class="row sp"><h3 style="margin:0">${fmes(p)}</h3>${c ? est(c.estado) + (c.publicado ? ' ' + tag('Publicado', 't-ok') : '') : tag('Abierto', 't-gr')}</div>
  ${c ? `<dl class="dl"><dt>Preparó</dt><dd>${esc(pname(c.preparado_por))} · ${fts(c.preparado_at)}</dd>${c.cerrado_por ? `<dt>Cerró</dt><dd>${esc(pname(c.cerrado_por))} · ${fts(c.cerrado_at)}</dd>` : ''}<dt>Sello</dt><dd><code class="sello">${esc(c.sello)}</code></dd></dl>` : ''}
  <div class="row no-print" style="margin-top:12px">
   ${!c || c.estado === 'preparado' ? '<button class="sec" data-a="pendientes">Revisar pendientes</button>' : ''}
   ${has('tesorero') && (!c || c.estado === 'preparado') ? '<button data-a="preparar">Preparar cierre</button>' : ''}
   ${has('aprobador') && c?.estado === 'preparado' && c.preparado_por !== me().id ? '<button data-a="cerrar">Cerrar el mes</button>' : ''}
   ${c?.estado === 'cerrado' && !c.publicado && has('aprobador', 'tesorero') ? '<button data-a="publicar">Publicar resumen a la congregación</button>' : ''}
   ${c ? '<button class="sec" data-a="ver-sello">Recalcular sello</button><button class="sec" data-a="imprimir">Imprimir o guardar PDF</button>' : ''}</div>
  ${c?.estado === 'preparado' && c.preparado_por === me().id ? '<p class="small mut">El cierre lo hace un aprobador distinto de quien lo preparó.</p>' : ''}</div>
  ${bloq ? `<h3>Pendientes del mes (${pend.length})</h3>${bloq.length ? `<div class="note">No se puede cerrar con ${bloq.length} pendiente(s) sin resolver ni justificar.</div>` : '<div class="note ok">No hay pendientes sin justificar.</div>'}
   ${lista('cierre-pend-' + p, pend, { que: 'pendientes del mes', pinta: fs => tbl(['Tipo', 'Registro', 'Fecha', 'Detalle', '$Monto', 'Justificación'], fs.map(x => ({ cells: [esc(PEND[x.tipo] || x.tipo), x.entidad === 'movimiento' ? `<button class="lnk" data-a="m" data-id="mov:${esc(x.id)}">${fol('M', x.folio)}</button>` : x.entidad === 'conteo' ? `<button class="lnk" data-a="m" data-id="conteo:${esc(x.id)}">${fol('C', x.folio)}</button>` : x.entidad === 'obligacion' ? '<a href="#obligaciones">Ver en Deudas</a>' : esc(x.entidad), fdate(x.fecha), esc(x.detalle), x.monto != null ? clp(x.monto) : '',
     x.justificacion ? esc(x.justificacion) : (['sin_respaldo', 'sin_confirmacion', 'deuda_sin_acuerdo'].includes(x.tipo) && has('tesorero') ? `<button class="lnk" data-a="m" data-id="justificar:${esc(x.id)}">Justificar</button>` : '')] })), 'Sin pendientes.') })}` : ''}
  ${c ? `<h3>Resumen</h3>${resumenHTML(c.resumen)}${(c.pendientes || []).length ? `<h3>Pendientes justificados</h3>${tbl(['Tipo', 'Detalle', 'Justificación'], c.pendientes.map(x => ({ cells: [esc(PEND[x.tipo]), esc(x.detalle), esc(x.justificacion)] })))}` : ''}` : '<p class="mut">Al preparar el cierre se calcula el resumen por fondo y el sello del período.</p>'}
  <h3 class="no-print">Meses cerrados</h3><div class="no-print">${lista('cierres', S.cierres, { que: 'meses cerrados', pinta: fs => tbl(['Mes', 'Estado', 'Cerró', 'Sello'], fs.map(x => ({ attrs: `class="clk" data-a="ir-cierre" data-id="${esc(x.periodo)}"`, cells: [fmes(x.periodo), est(x.estado) + (x.publicado ? ' ' + tag('Publicado', 't-ok') : ''), x.cerrado_por ? esc(pname(x.cerrado_por)) : '', `<code class="small">${esc(x.sello.slice(0, 16))}…</code>`] })), 'Ningún mes cerrado aún.') })}</div>`;
};

/* ----- deudas (obligaciones) ----- */
const saldoOblig = o => o.monto - S.cuotas.filter(c => c.obligacion_id === o.id && c.pagado >= c.monto).reduce((s, c) => s + +c.capital, 0) - S.movs.filter(m => m.obligacion_id === o.id && !m.cuota_id && cuenta(m)).reduce((s, m) => s + +m.monto, 0);
const TIPO_OBLIG = { hipoteca: 'Hipoteca', prestamo: 'Préstamo', otra: 'Otra deuda' };
const pagoPorAprobar = c => S.movs.some(m => m.cuota_id === c.id && m.estado === 'por_aprobar');
const estadoCuota = c => c.pagado >= c.monto ? (pagoPorAprobar(c) ? tag('Pago por aprobar', 't-pe') : tag('Pagada', 't-ok')) : c.vencimiento < hoy() ? tag('Vencida', 't-pe') : c.vencimiento <= addDays(hoy(), 7) ? tag('Vence pronto', 't-pe') : tag('Pendiente', 't-gr');
// Primero lo que importa: cuánto falta y cuál es la próxima cuota. Los datos de la deuda y el calendario completo quedan plegados.
function deudaCard(o) {
  const cs = S.cuotas.filter(c => c.obligacion_id === o.id), s = saldoOblig(o), pag = cs.filter(c => c.pagado >= c.monto && !pagoPorAprobar(c)).length, prox = cs.find(c => c.pagado < c.monto);
  const porAprobar = S.movs.filter(m => m.obligacion_id === o.id && m.estado === 'por_aprobar').reduce((a, m) => a + +m.monto, 0);
  const pct = o.monto > 0 ? Math.max(0, Math.floor((1 - s / o.monto) * 1000) / 10) : 0, tes = has('tesorero');
  const meta = (S.metas || []).find(x => x.obligacion_id === o.id && x.activa !== false);
  return `<article class="card deuda"><div class="row sp"><h3 style="margin:0">${esc(o.nombre)}</h3>${tag(TIPO_OBLIG[o.tipo] || o.tipo, 't-gr')}</div>
  <p class="meta-n"><b>${clp(Math.max(0, s))}</b> <span>por pagar de ${clp(o.monto)}</span></p>
  <div class="meta-bar${s <= 0 ? ' ok' : ''}"><progress max="100" value="${pct}" aria-label="Pagado de ${esc(o.nombre)}">${fpct(pct)}</progress></div>
  <p class="meta-d">${fpct(pct)} pagado${cs.length ? `. ${pag} de ${cs.length} cuotas pagadas` : ''}.${porAprobar ? ` Ya descuenta ${clp(porAprobar)} en pagos que esperan aprobación.` : ''}</p>
  ${pideAsamblea(o) && !o.acuerdo_id ? `<div class="note"><b>Falta el acuerdo de la asamblea.</b> El estatuto (art. 22) pide que la asamblea apruebe ${o.tipo === 'hipoteca' ? 'una hipoteca' : 'un préstamo'}. Mientras no se enlace, la deuda queda en los pendientes del mes.${o.justificacion_acuerdo ? ` Justificación: ${esc(o.justificacion_acuerdo)}` : ''}
    ${has('tesorero') || has('secretario') ? `<div class="row acc"><button class="sec" data-a="m" data-id="oblig-acuerdo:${esc(o.id)}">Enlazar acuerdo de asamblea</button></div>` : ''}</div>` : ''}
  ${prox ? `<div class="prox"><div><span class="small mut">Próxima cuota</span><div><b>N° ${esc(prox.numero)}</b>: ${clp(prox.monto - prox.pagado)}, vence el ${ftime(prox.vencimiento)} ${prox.vencimiento < hoy() ? tag('Vencida', 't-pe') : prox.vencimiento <= addDays(hoy(), 7) ? tag('Vence pronto', 't-pe') : ''}</div></div>${tes ? `<button data-a="m" data-id="mov-nuevo:cuota:${esc(prox.id)}">Registrar pago</button>` : ''}</div>`
    : !cs.length && s > 0 ? `<div class="prox"><div><span class="small mut">Sin calendario de cuotas</span><div>Los abonos se registran directo contra la deuda.</div></div>${tes ? `<button data-a="m" data-id="mov-nuevo:obligacion:${esc(o.id)}">Registrar abono</button>` : ''}</div>` : ''}
  <details class="mas"><summary>Datos de la deuda</summary><dl class="dl"><dt>Acreedor</dt><dd>${esc(o.acreedor)}${o.persona_id ? ' (' + esc(pname(o.persona_id)) + ')' : ''}</dd>${o.documento ? `<dt>Documento</dt><dd>${esc(o.documento)}</dd>` : ''}<dt>Fondo que la paga</dt><dd>${esc(fname(o.fondo_id))}</dd><dt>Desde</dt><dd>${ftime(o.inicio)}</dd>${o.acuerdo_id ? `<dt>Acuerdo de asamblea</dt><dd>${esc(acuTxt(S.acuerdos.find(a => a.id === o.acuerdo_id)))}</dd>` : ''}${o.dia_pago ? `<dt>Día de pago</dt><dd>El ${esc(o.dia_pago)} de cada mes</dd>` : ''}</dl>${atts(adjDe('obligacion', o.id))}</details>
  ${cs.length ? `<details class="mas"${cs.length <= 12 ? ' open' : ''}><summary>Calendario de cuotas (${cs.length})</summary>${lista('cuotas-' + o.id, cs, { que: 'cuotas de ' + o.nombre, abrirEn: l => l.findIndex(c => c.pagado < c.monto), pinta: fs => tbl(['N°', 'Vence', '$Cuota', '$Capital', '$Pagado', 'Estado', ''], fs.map(c => ({ cells: [c.numero, fdate(c.vencimiento), clp(c.monto), clp(c.capital), clp(c.pagado), estadoCuota(c),
    c.pagado < c.monto && tes ? `<button class="lnk" data-a="m" data-id="mov-nuevo:cuota:${esc(c.id)}">Registrar pago</button>` : ''] }))) })}</details>` : ''}
  <div class="row acc">${tes ? `<button class="sec" data-a="m" data-id="cuotas:${esc(o.id)}">${cs.length ? 'Agregar cuotas' : 'Cargar calendario'}</button><button class="sec" data-a="m" data-id="adjuntar:obligacion:${esc(o.id)}">Adjuntar documento</button>${meta ? '' : `<button class="sec" data-a="m" data-id="meta:nueva:${esc(o.id)}">Crear meta</button>`}` : ''}${meta ? '<a href="#metas">Ver su meta</a>' : ''}</div></article>`;
}
V.obligaciones = () => `<div class="row sp"><h2 style="margin:0">Deudas</h2>${has('tesorero') ? '<button data-a="m" data-id="oblig-nueva">Agregar deuda</button>' : ''}</div>
  ${intro('Hipoteca, préstamos y otras deudas de la iglesia. Lo que falta por pagar se calcula desde los pagos registrados.', ['Cada pago se registra contra su cuota. La cuota descuenta su capital de la deuda cuando queda pagada completa.', 'Si la deuda no tiene calendario, cada abono descuenta entero.', 'Un pago anulado deja de contar. Nada se edita ni se borra.', 'En Metas se ve el mismo avance, y se puede compartir con los miembros o con toda la iglesia.'])}
  ${S.obligs.length ? lista('deudas', S.obligs, { que: 'deudas', n: 6, pinta: fs => `<div class="deudas">${fs.map(deudaCard).join('')}</div>` }) : `<div class="empty"><p>Aún no hay deudas registradas.</p>${has('tesorero') ? '<p class="small">Registra la hipoteca o un préstamo para seguir sus pagos.</p>' : ''}</div>`}`;

/* ----- metas ----- */
// Cómo quiere ver el avance quien mira: en porcentaje o en monto. Se recuerda en este equipo.
let metasVer = 'pct'; try { if (localStorage.getItem('tes-metas-ver') === 'monto') metasVer = 'monto'; } catch { }
const VISIBLE = { tesoreria: ['Solo tesorería', 't-gr'], miembros: ['La ven los miembros', 't-ok'], publico: ['Pública', 't-ok'] };
const horaCL = t => new Date(t).toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const vivoTxt = (al, err) => err || S.offline || !navigator.onLine ? 'Sin conexión: se muestra lo último que se recibió.' : al ? `<span class="punto" aria-hidden="true"></span>Se actualiza solo. Última revisión: <time datetime="${esc(al)}">${horaCL(al)}</time>` : '';
const metasBarra = (elegir, al, err) => `<div class="row sp metas-b">${elegir ? `<fieldset class="ver"><legend>Ver el avance en</legend><div class="segc">${[['pct', 'Porcentaje'], ['monto', 'Monto']].map(([k, n]) => `<label><input type="radio" name="mver" id="mv-${k}" value="${k}" data-metasver="1" ${metasVer === k ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>` : '<span></span>'}<p class="vivo small mut" id="metas-vivo">${vivoTxt(al, err)}</p></div>`;
// La dirección donde se abre la app, sin lo que va después de #: base de los enlaces que se comparten (recibos y metas).
const urlBase = () => (location.origin + location.pathname).replace(/#.*$/, '').replace(/\/?$/, '/');
// Base de los enlaces que se comparten: la dirección principal; si no hay, la de Configuración; si tampoco, la de esta pantalla.
const baseEnlaces = () => (PRINCIPAL || S.cfg.url_publica || (location.origin + location.pathname)).replace(/#.*$/, '').replace(/\/?$/, '/');
const urlAvance = () => baseEnlaces() + '#avance';
// Una meta. Quien no es de tesorería recibe solo lo que tesorería publicó: si la meta es «solo porcentaje», no llegan montos (x.total no existe).
function metaCard(x, { tes = false } = {}) {
  const montos = x.total != null, deuda = x.tipo === 'deuda', pct = +x.pct || 0, pt = Math.min(+x.pct_tramite || 0, 100 - pct);
  const modo = !montos ? 'pct' : !tes && x.mostrar === 'monto' ? 'monto' : metasVer;
  const hecho = deuda ? 'pagado' : 'reunido', falta = deuda ? 'Falta pagar' : 'Falta reunir';
  const cab = modo === 'monto' ? `<b>${clp(x.avance)}</b> <span>${deuda ? 'pagados' : 'reunidos'} de ${clp(x.total)}</span>` : `<b>${fpct(pct)}</b> <span>${hecho}</span>`;
  const det = x.cumplida ? (montos ? `${deuda ? 'Se pagó' : 'Se reunió'} el total: ${clp(x.total)}.` : deuda ? 'La deuda está pagada.' : 'Se reunió el total.')
    : montos ? (modo === 'monto' ? `${fpct(pct)} ${hecho}. ` : `${clp(x.avance)} de ${clp(x.total)}. `) + `${falta} ${clp(x.falta)}.` : '';
  const cu = x.cuotas, px = x.proxima;
  const lineas = [
    cu && `${esc(cu.pagadas)} de ${esc(cu.total)} cuotas pagadas.${px ? ` Próxima: cuota ${esc(px.numero)}, vence el ${ftime(px.vencimiento)}${px.monto != null ? ` (${clp(px.monto - (px.pagado || 0))})` : ''}.` : ''}${cu.vencidas ? ' ' + tag(cu.vencidas === 1 ? '1 cuota vencida' : cu.vencidas + ' cuotas vencidas', 't-pe') : ''}`,
    pt > 0 && `<span class="tram-t">${montos ? `Por aprobar: ${clp(x.en_tramite)} (${fpct(pt)}).` : `Hay pagos por aprobar (${fpct(pt)}).`} Se suma al avance cuando otra persona lo apruebe.</span>`,
    x.hasta && `Fecha para cumplirla: ${ftime(x.hasta)}${!x.cumplida && x.hasta < hoy() ? ' ' + tag('Plazo vencido', 't-pe') : ''}`,
    x.ultimo_pago ? `${deuda ? 'Último pago' : 'Último ingreso'}: ${ftime(x.ultimo_pago)}` : !x.cumplida && (deuda ? 'Aún no hay pagos aprobados.' : 'Aún no hay ingresos aprobados.')].filter(Boolean);
  return `<article class="card meta${x.cumplida ? ' cumplida' : ''}${x.activa === false ? ' archivada' : ''}"><div class="row sp"><h3 style="margin:0">${esc(x.nombre)}</h3><div class="row">${x.cumplida ? tag('✓ Cumplida', 't-ok') : ''}${tag(deuda ? 'Deuda' : 'Recaudación', 't-gr')}${tes && VISIBLE[x.visible] ? tag(...VISIBLE[x.visible]) : ''}${x.activa === false ? tag('Archivada', 't-gr') : ''}</div></div>
  <p class="meta-n">${cab}</p>
  <div class="meta-bar${x.cumplida ? ' ok' : ''}"><progress max="100" value="${pct}" aria-label="Avance de ${esc(x.nombre)}">${fpct(pct)}</progress>${pt > 0 ? `<span class="tram" aria-hidden="true" style="left:${pct}%;width:${pt}%"></span>` : ''}</div>
  ${det ? `<p class="meta-d">${det}</p>` : ''}${lineas.length ? `<ul class="meta-l">${lineas.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
  ${tes ? `<details class="mas"><summary>Detalle para tesorería</summary><dl class="dl"><dt>Quién la ve</dt><dd>${esc({ tesoreria: 'Solo tesorería, el directorio y la comisión revisora', miembros: 'También los miembros con usuario', publico: 'Cualquiera con el enlace' }[x.visible] || '')}</dd>
    ${x.visible !== 'tesoreria' ? `<dt>Qué ven los demás</dt><dd>${esc({ ambos: 'Porcentaje y montos', porcentaje: 'Solo el porcentaje, sin montos', monto: 'Montos, con el porcentaje al lado' }[x.mostrar] || '')}</dd>` : ''}
    ${deuda ? `<dt>Pagado en dinero</dt><dd>${clp(x.pagado_en_dinero)} en ${x.pagos === 1 ? '1 pago' : esc(x.pagos) + ' pagos'}${x.pagado_en_dinero > x.avance ? '. Incluye intereses: el avance cuenta solo el capital.' : ''}</dd>` : `<dt>Fondo</dt><dd>${esc(fname(x.fondo_id))}</dd><dt>Cuenta ingresos desde</dt><dd>${ftime(x.desde)}</dd><dt>Ingresos contados</dt><dd>${esc(x.pagos)}</dd>`}
    ${x.notas ? `<dt>Nota interna</dt><dd>${esc(x.notas)}</dd>` : ''}</dl></details>
  <div class="row acc">${has('tesorero') ? `<button class="sec" id="me-${esc(x.id)}" data-a="m" data-id="meta:${esc(x.id)}">Editar meta</button>` : ''}${deuda ? '<a href="#obligaciones">Ver la deuda y sus cuotas</a>' : ''}</div>` : ''}</article>`;
}
V.metas = () => {
  const tes = veTes(), puede = has('tesorero'), l = S.metas || [], act = l.filter(x => x.activa !== false).sort((a, b) => !!a.cumplida - !!b.cumplida), arch = l.filter(x => x.activa === false);
  const elegir = act.some(x => x.total != null && (tes || x.mostrar !== 'monto'));
  const sinMeta = puede ? S.obligs.filter(o => !l.some(x => x.obligacion_id === o.id && x.activa !== false)) : [];
  return `<div class="row sp"><h2 style="margin:0">Metas</h2>${puede ? '<button data-a="m" data-id="meta">Crear meta</button>' : ''}</div>
  ${intro('Cuánto se ha pagado de una deuda o cuánto se ha reunido para un propósito, y cuánto falta.', ['El avance se calcula en el momento desde los movimientos de tesorería: nadie lo escribe a mano.', 'Solo cuentan los movimientos aprobados. Lo que espera aprobación se muestra aparte, con la barra rayada.', 'En una deuda cuenta el capital: cada cuota pagada completa y cada abono.', 'En una recaudación cuentan los ingresos del fondo desde la fecha que se fijó. No se descuentan los gastos.', ...(tes ? ['Tesorería decide quién ve cada meta y si se muestran montos o solo el porcentaje.'] : [])])}
  ${act.length ? metasBarra(elegir, S.metasAl, S.metasErr) + `<div class="metas">${act.map(x => metaCard(x, { tes })).join('')}</div>`
    : `<div class="empty"><p>${puede ? 'Aún no hay metas.' : 'Tesorería aún no publica metas.'}</p>${puede ? `<p class="small">Crea una para seguir el pago de una deuda o lo que se reúne en un fondo.</p>${sinMeta.length ? `<div class="row" style="justify-content:center">${sinMeta.map(o => `<button class="sec" data-a="m" data-id="meta:nueva:${esc(o.id)}">Crear meta para ${esc(o.nombre)}</button>`).join('')}</div>` : ''}` : ''}</div>`}
  ${act.length && sinMeta.length ? `<p class="small mut">Deudas sin meta: ${sinMeta.map(o => `<button class="lnk" data-a="m" data-id="meta:nueva:${esc(o.id)}">${esc(o.nombre)}</button>`).join(' ')}</p>` : ''}
  ${tes && act.some(x => x.visible === 'publico') ? `<div class="card compartir"><h3 style="margin-top:0">Página pública de metas</h3><p class="small mut">Cualquiera con este enlace ve las metas marcadas como públicas, sin usuario ni contraseña. Sirve para proyectarla en una reunión.</p><p><code>${esc(urlAvance())}</code></p>
    <div class="row"><button class="sec" data-a="copiar" data-id="${esc(urlAvance())}">Copiar enlace</button><button class="sec" data-a="compartir" data-id="${esc(urlAvance())}" data-t="Metas de ${esc(S.cfg.iglesia || 'la iglesia')}">Compartir</button><a href="#avance">Abrir la página</a></div></div>` : ''}
  ${arch.length ? `<details class="mas"><summary>Metas archivadas (${arch.length})</summary><div class="metas">${arch.map(x => metaCard(x, { tes })).join('')}</div></details>` : ''}`;
};
// En vivo: mientras se mira la pantalla de metas (o su página pública), se vuelve a pedir el avance cada 15 segundos.
// No cuenta como actividad: la sesión se cierra igual si nadie toca nada. Con la pestaña oculta o sin señal no se pide nada.
const METAS_CADA = 15000;
let metasPidiendo = false;
async function refrescarMetas() {
  if (metasPidiendo || document.hidden || S.busy) return;
  const pub = S.pub?.r?.k === 'a' && !S.pub.cargando, dentro = !S.pub && S.session && S.loaded && !S.recovery && S.mfa !== 'verificar' && !!me() && ['metas', 'inicio'].includes(view());
  if (!pub && !dentro) return;
  metasPidiendo = true;
  try {
    if (pub) {
      const { data, error } = await sb.rpc('metas_publicas', {});
      if (error) { S.pub.sinRed = true; } else { const previas = S.pub.data?.metas, cambio = JSON.stringify(data?.metas) !== JSON.stringify(previas); S.pub.data = data; S.pub.sinRed = false; if (cambio) { anunciarMetas(data?.metas, previas); draw(); return; } }
      const v = $('#metas-vivo'); if (v) v.innerHTML = vivoTxt(S.pub.data?.al, S.pub.sinRed);
    } else {
      const antes = S.metas || [], r = await cargarMetas(), cambio = JSON.stringify(r.metas) !== JSON.stringify(antes);
      Object.assign(S, r);
      if (cambio) { anunciarMetas(r.metas, antes); draw(); return; }
      const v = $('#metas-vivo'); if (v) v.innerHTML = vivoTxt(S.metasAl, S.metasErr);
    }
  } catch { } finally { metasPidiendo = false; }
}
// Quien usa lector de pantalla oye el cambio sin que la página le quite el foco.
function anunciarMetas(nuevas, antes) {
  const viejas = antes || [], t = (nuevas || []).filter(x => { const a = viejas.find(y => y.id === x.id); return a && a.pct !== x.pct; }).map(x => `${x.nombre}: ${fpct(x.pct)}`).join('. ');
  const v = $('#vivo'); if (v && t) v.textContent = 'Avance actualizado. ' + t;
}
setInterval(refrescarMetas, METAS_CADA);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescarMetas(); });
addEventListener('online', refrescarMetas);

/* ----- personas ----- */
V.personas = () => {
  const ord = S.f.pord || 'nombre';
  const l = ord === 'apellido' ? [...S.personas].sort((a, b) => sinTildes(nombreOrden(a)).localeCompare(sinTildes(nombreOrden(b)), 'es')) : S.personas;
  return `<div class="row sp"><h2 style="margin:0">Personas</h2>${has('admin', 'tesorero', 'receptor', 'secretario') ? '<button data-a="m" data-id="persona-nueva">Agregar persona</button>' : ''}</div>
  ${intro('Hermanos, aportantes, beneficiarios y proveedores, con los datos justos para registrar sus aportes y pagos.', ['Cada persona da su consentimiento (Ley 19.628): lo acepta al entrar con su usuario, o tesorería lo marca cuando la persona lo autoriza. Sin él no se le emiten recibos.', 'Quien integra el directorio, o es familiar directo de alguien que lo integra, lleva una marca: sus pagos piden el acuerdo que los respalda y los aprueba otra persona.', 'Una ficha no se borra. Si la persona lo pide, se retiran sus datos y quedan solo los montos.'])}
  ${lista('personas', l, { que: 'personas', buscar: 'Nombre, correo o teléfono', sinCoincidencias: 'Nadie coincide con esa búsqueda.',
    coincide: (p, q) => { const qn = q.replace(/\D/g, ''); return coincide([p.nombre, p.email, p.cargo].join(' '), q) || (qn.length >= 4 && String(p.telefono || '').replace(/\D/g, '').includes(qn)); },
    extra: `<div><label for="pord">Ordenar por</label><select id="pord" data-flt="pord">${opts({ nombre: 'Nombre', apellido: 'Apellido' }, ord)}</select></div>`,
    resumen: (f, e) => e.q.trim() && f.length ? `<p class="small mut">${f.length === 1 ? '1 persona encontrada' : fnum(f.length) + ' personas encontradas'}</p>` : '',
    pinta: fs => tbl(['Nombre', 'Contacto', 'Marcas', 'Roles', ''], fs.map(p => ({ attrs: `class="clk" data-a="m" data-id="persona:${esc(p.id)}"`, cells: [`<b>${esc(ord === 'apellido' ? nombreOrden(p) : p.nombre)}</b>${p.cargo ? '<div class="small mut">' + esc(p.cargo) + '</div>' : ''}`, [p.email && esc(p.email), p.telefono && `<span class="d">${esc(telefonoMostrar(p.telefono))}</span>`].filter(Boolean).join('<br>'),
    [p.tipo === 'entidad' && tag('Empresa o entidad', 't-gr'), p.directorio && tag('Directorio', 't-pe'), p.familiar_directorio && tag('Familiar de directorio', 't-pe'), p.anonimizado && tag('Datos retirados', 't-gr'), !p.activo && !p.anonimizado && tag('Inactiva', 't-gr')].filter(Boolean).join(' '),
    esc(p.roles.map(r => ROLES[r]).join(', ')) + (p.tope_aprobacion != null ? `<div class="small mut">Tope ${clp(p.tope_aprobacion)}</div>` : ''), veAportes() && S.compromisos.some(c => c.persona_id === p.id) ? tag('Compromiso templo', 't-ok') : ''] })), 'Aún no hay personas registradas.') })}`;
};

/* ----- acuerdos ----- */
V.acuerdos = () => `<div class="row sp"><h2>Acuerdos</h2>${has('secretario', 'tesorero') ? '<button data-a="m" data-id="acuerdo-nuevo">Registrar acuerdo</button>' : ''}</div>
  ${intro('Acuerdos del directorio o de la asamblea que respaldan pagos y entregas habituales.', ['Con el acuerdo cargado, una entrega solo necesita la confirmación de quien la recibe.'])}
  ${lista('acuerdos', S.acuerdos, { que: 'acuerdos', buscar: 'Acta o materia', texto: a => [a.numero, a.materia, a.organo, fdate(a.fecha)].join(' '),
    pinta: fs => tbl(['Fecha', 'Órgano', 'Acta', 'Materia', 'Vigencia', 'Movimientos', 'Acta adjunta'], fs.map(a => ({ cells: [fdate(a.fecha), a.organo === 'asamblea' ? 'Asamblea' : 'Directorio', esc(a.numero || ''), esc(a.materia), a.vigente_hasta ? 'Hasta ' + fdate(a.vigente_hasta) : 'Indefinida', S.movs.filter(m => m.acuerdo_id === a.id).length, (adjDe('acuerdo', a.id).length ? tag('Sí', 't-ok') : tag('Falta', 't-pe')) + (has('secretario', 'tesorero') ? ` <button class="lnk" data-a="m" data-id="adjuntar:acuerdo:${esc(a.id)}">Adjuntar</button>` : '')] })), 'Aún no hay acuerdos.') })}`;

/* ----- inventario (estatuto, art. 26 e) ----- */
const BIEN_CAT = { mobiliario: 'Mobiliario', sonido: 'Sonido e iluminación', instrumento: 'Instrumento musical', computacion: 'Computación y proyección', cocina: 'Cocina', vehiculo: 'Vehículo', inmueble: 'Inmueble', otro: 'Otro' };
const BIEN_EST = { bueno: ['Bueno', 't-ok'], regular: ['Regular', 't-pe'], malo: ['Malo', 't-pe'] };
const BIEN_ORIGEN = { compra: 'Comprado', donacion: 'Donado', otro: 'Otro' };
const folB = b => fol('B', b.folio);
const enUso = b => !b.baja_fecha;
// Los gastos del libro que pueden haber pagado un bien: egresos vigentes o por aprobar, los más nuevos primero.
const pagosOpts = (actual = null) => S.movs.filter(m => m.tipo === 'egreso' && (['vigente', 'por_aprobar'].includes(m.estado) || m.id === actual))
  .map(m => [m.id, `${fol('M', m.folio)} · ${fdate(m.fecha)} · ${clp(m.monto)} · ${String(m.glosa || '').slice(0, 50)}`]);
V.inventario = () => {
  const bs = S.bienes || [], uso = bs.filter(enUso), valor = uso.reduce((t, b) => t + (+b.valor || 0), 0), sinValor = uso.filter(b => b.valor == null).length;
  return `<div class="row sp"><h2>Inventario</h2><div class="row no-print">${has('tesorero') ? '<button data-a="m" data-id="bien-nuevo">Agregar bien</button>' : ''}${bs.length ? '<button class="sec" data-a="imprimir">Imprimir o guardar PDF</button>' : ''}</div></div>
  ${intro('Los bienes de la iglesia: qué son, dónde están, quién los tiene y en qué estado.', ['El estatuto (art. 26) pide al tesorero llevar este inventario. Entra al balance anual que revisa la comisión revisora.',
    'Cada bien lleva un número (B-00001) para etiquetarlo. Si se compró con un gasto del libro, se enlaza a ese pago.', 'Nada se borra: un bien que se vende, se pierde o ya no sirve se da de baja con su fecha y su motivo.'])}
  ${bs.length ? `<div class="card"><dl class="dl"><dt>Bienes en uso</dt><dd>${fnum(uso.length)}</dd><dt>Valor anotado</dt><dd>${clp(valor)}</dd>${sinValor ? `<dt>Sin valor anotado</dt><dd>${fnum(sinValor)} ${sinValor === 1 ? 'bien' : 'bienes'}</dd>` : ''}${bs.length > uso.length ? `<dt>Dados de baja</dt><dd>${fnum(bs.length - uso.length)}</dd>` : ''}</dl></div>` : ''}
  ${bs.length ? lista('bienes', bs, { que: 'bienes', buscar: 'Bien, lugar o responsable', texto: b => [folB(b), b.nombre, b.ubicacion, BIEN_CAT[b.categoria], b.responsable_id ? pname(b.responsable_id) : '', b.notas].join(' '),
    filtros: [fSel('uso', 'Mostrar', [['uso', 'En uso'], ['baja', 'Dados de baja']], (b, v) => v === 'uso' ? enUso(b) : !enUso(b), { todos: 'Todos', inicial: 'uso' }),
              fSel('cat', 'Categoría', filas => Object.entries(BIEN_CAT).filter(([k]) => filas.some(b => b.categoria === k)), (b, v) => b.categoria === v, { todos: 'Todas' })],
    pinta: fs => tbl(['N°', 'Bien', 'Cantidad', 'Dónde está', 'Responsable', 'Estado', '$Valor'], fs.map(b => ({ attrs: `class="clk" data-a="m" data-id="bien:${esc(b.id)}"`,
      cells: [folB(b), `${esc(b.nombre)}<div class="small mut">${esc(BIEN_CAT[b.categoria] || b.categoria)}</div>`, fnum(b.cantidad), esc(b.ubicacion || '—'), esc(b.responsable_id ? pname(b.responsable_id) : '—'),
              enUso(b) ? tag(...BIEN_EST[b.estado]) : tag('De baja', 't-gr'), b.valor == null ? '—' : clp(b.valor)] }))) })
  : `<div class="empty"><p>Aún no hay bienes en el inventario.</p>${has('tesorero') ? '<p class="small">Parte por lo más valioso: equipos de sonido, instrumentos, proyector, sillas.</p>' : ''}</div>`}`;
};

/* ----- revisión ----- */
V.revision = () => {
  const ob = S.obs;
  return `<div class="row sp"><h2>Revisión</h2><div class="row">${has('revisor') ? '<button data-a="m" data-id="obs-nueva">Nueva observación</button>' : ''}<button class="sec" data-a="integridad">Verificar huellas</button><button class="sec" data-a="exportar">Exportar todo (Excel)</button><button class="sec" data-a="exportar-adj">Descargar adjuntos (zip)</button></div></div>
  ${intro('La comisión revisora puede leer todo durante el año y dejar aquí sus observaciones.', ['Cada observación queda con su estado, su responsable y su historial. Nada se borra.', 'La exportación trae todos los registros en un Excel, para rehacer los saldos por cuenta propia.'])}
  <div id="integ"></div>
  ${lista('observaciones', ob, { que: 'observaciones', buscar: 'Texto, referencia o responsable', filtros: [fEstado()], texto: o => [o.texto, o.entidad, o.referencia, o.responsable_id ? pname(o.responsable_id) : '', o.prioridad].join(' '),
    pinta: fs => tbl(['Fecha', 'Sobre', 'Observación', 'Prioridad', 'Responsable', 'Estado', 'Respuestas'], fs.map(o => ({ attrs: `class="clk" data-a="m" data-id="obs:${esc(o.id)}"`, cells: [fdate(horaChile(o.created_at)), esc(o.entidad) + (o.referencia ? ' ' + esc(o.referencia) : ''), `<span class="corta">${esc(o.texto)}</span>`, esc(o.prioridad), esc(o.responsable_id ? pname(o.responsable_id) : ''), est(o.estado), S.resp.filter(r => r.observacion_id === o.id).length] })), 'No hay observaciones.') })}`;
};

/* ----- cartola ----- */
// De quién es cada abono y a qué corresponde lo propone web/cartola.js; aquí se junta con lo que la app ya sabe y se muestra. Nada se registra solo.
const reciboDe = mov => mov?.recibo_id ? S.recibos.find(r => r.id === mov.recibo_id) : null;
// Con qué personas se registró antes un abono que venía con ese mismo nombre, de la más reciente a la más antigua.
const antesCon = nombre => [...new Set(S.cartola.filter(l => l.movimiento_id && quienDice(l.descripcion) === nombre).sort((a, b) => a.fecha < b.fecha ? 1 : -1)
  .map(l => reciboDe(S.movs.find(m => m.id === l.movimiento_id))?.persona_id).filter(Boolean))];
// Lo que se propone para una línea: las personas posibles, el compromiso de la primera, para qué es y qué mes le toca. «persona» fija a alguien ya elegido.
function propuesta(l, persona) {
  const quienes = quienPuedeSer(l.descripcion, S.personas, antesCon), p = persona !== undefined ? S.personas.find(x => x.id === persona) || null : quienes[0]?.persona || null;
  const comp = p ? S.compromisos.find(c => c.persona_id === p.id && c.activo && c.inicio <= l.fecha && (!c.fin || c.fin >= l.fecha)) || S.compromisos.find(c => c.persona_id === p.id && c.activo) || null : null;
  return { quienes, persona: p, como: quienes.find(x => x.persona === p)?.como, comp, es: paraQueEs(+l.monto, comp), mes: mesPorPagar(comp, S.recibos, l.fecha, S.cfg.fecha_inicio) };
}
// Movimientos ya registrados que calzan en cuenta, monto y fecha cercana. Entre dos iguales va primero el de la persona que dice el banco.
function yaRegistrados(l, quienes) {
  return S.movs.filter(m => cuenta(m) && !m.conciliado && (m.custodia_id === l.custodia_id || m.custodia_destino_id === l.custodia_id) && (m.tipo === 'traspaso' ? (m.custodia_destino_id === l.custodia_id ? m.monto : -m.monto) : sign(m)) === +l.monto)
    .map(m => ({ m, d: Math.abs((new Date(m.fecha) - new Date(l.fecha)) / 864e5), otro: quienes.some(q => q.persona.id === reciboDe(m)?.persona_id) ? 0 : 1 })).filter(x => x.d <= 10).sort((a, b) => a.otro - b.otro || a.d - b.d).slice(0, 3);
}
// Una transferencia puede venir ya incluida en el conteo de un culto: si se registra otra vez, el ingreso queda doble.
const conteoCercano = l => S.movs.find(m => cuenta(m) && m.origen === 'conteo' && m.tipo === 'ingreso' && m.medio === 'transferencia' && m.custodia_id === l.custodia_id && !m.conciliado && +m.monto >= +l.monto && Math.abs((new Date(m.fecha) - new Date(l.fecha)) / 864e5) <= 7);
const COMO = { antes: 'Así se registró la vez anterior.', completo: 'Su nombre coincide.', parecido: 'Nombre parecido: revisa si es esta persona.' };
const PARA_QUE = { cuota: x => `Cuota de ${esc(fmes(x.mes))} (termina en 1).`, aporte: () => 'Aporte al templo (termina en 1).', ofrenda: () => 'Ofrenda.', duda: () => 'Es el monto de su cuota, pero no termina en 1: pregúntale si es cuota u ofrenda.' };
function sugerencia(l) {
  const x = +l.monto > 0 ? propuesta(l) : { quienes: [] }, ya = yaRegistrados(l, x.quienes);
  const unir = ya.length ? `<div class="sug-l"><span class="small mut">Ya registrado, para unir</span>${ya.map(({ m }) => { const r = reciboDe(m); return `<button class="lnk" data-a="conc" data-id="${esc(m.id)}|${esc(l.id)}">Unir con ${fol('M', m.folio)} ${esc((r ? pname(r.persona_id) + ' · ' : '') + m.glosa.slice(0, 40))}</button>`; }).join('')}</div>` : '';
  if (+l.monto < 0) return unir || '<span class="small mut">Sin coincidencias. Regístralo en el Libro y vuelve para unirlo.</span>';
  if (S.cfg.fecha_inicio && l.fecha < S.cfg.fecha_inicio) return unir + `<span class="small mut">Es anterior al ${fdate(S.cfg.fecha_inicio)}, cuando parte el registro oficial: va en la carga inicial. Aquí puedes ignorarla.</span>`;
  if (cerrado(l.fecha)) return unir + `<span class="small mut">El mes de ${esc(fmes(l.fecha))} está cerrado: ya no se registra ahí.</span>`;
  const templo = ['cuota', 'aporte'].includes(x.es), emitir = `<button class="lnk" data-a="m" data-id="recibo-nuevo:linea:${esc(l.id)}">Emitir recibo</button>`, ofrenda = `<button class="lnk" data-a="m" data-id="mov-nuevo:linea:${esc(l.id)}">Registrar ofrenda</button>`;
  return unir + `<div class="sug-l">${ya.length ? '<span class="small mut">O regístralo</span>' : ''}<span><b>${x.persona ? esc(x.persona.nombre) : 'No encontré a nadie con ese nombre en Personas.'}</b>${x.persona ? ` <span class="small mut">${COMO[x.como]}</span>` : ''}</span>
    <span>${PARA_QUE[x.es](x)}</span><span class="row">${templo || x.es === 'duda' ? emitir + ofrenda : ofrenda + emitir}</span></div>`;
}
V.cartola = () => {
  const pend = S.cartola.filter(l => !l.movimiento_id && !l.ignorada);
  return `<div class="row sp"><h2>Cartola y conciliación</h2><button data-a="m" data-id="cartola-imp">Importar cartola</button></div>
  <p class="mut" style="margin-top:0">Importa el archivo de movimientos del banco o de Mercado Pago y crúzalo con lo registrado. Para cada abono el sistema propone de quién es y a qué corresponde: revísalo antes de confirmar.</p>
  <h3>Líneas por conciliar (${pend.length})</h3>${lista('cartola-pend', pend, { que: 'líneas por conciliar', buscar: 'Descripción, monto o cuenta', texto: l => [l.descripcion, l.monto, l.documento, cname(l.custodia_id), fdate(l.fecha)].join(' '),
    pinta: fs => tbl(['Cuenta', 'Fecha', 'Descripción', '$Monto', 'Sugerencia', ''], fs.map(l => ({ cells: [esc(cname(l.custodia_id)), fdate(l.fecha), esc(l.descripcion), sclp(l.monto), sugerencia(l), `<button class="lnk" data-a="m" data-id="ignorar:${esc(l.id)}">Ignorar</button>`] })), 'No hay líneas pendientes.') })}
  <h3>Conciliadas</h3>${lista('cartola-ok', S.cartola.filter(l => l.movimiento_id), { que: 'líneas conciliadas', buscar: 'Descripción o monto', texto: l => [l.descripcion, l.monto, l.documento, fdate(l.fecha)].join(' '),
    pinta: fs => tbl(['Fecha', 'Descripción', '$Monto', 'Movimiento', ''], fs.map(l => { const m = S.movs.find(x => x.id === l.movimiento_id); return { cells: [fdate(l.fecha), esc(l.descripcion), sclp(l.monto), m ? fol('M', m.folio) + ' ' + esc(m.glosa) : '', `<button class="lnk" data-a="desconc" data-id="${esc(l.id)}">Deshacer</button>`] }; }), 'Nada conciliado aún.') })}`;
};

/* ----- bitácora ----- */
// La bitácora crece con cada cosa que se hace. No se carga entera: se pide al servidor una página, ya filtrada.
const BIT_ACCION = { INSERT: 'Alta', UPDATE: 'Cambio', LOGIN: 'Inicio de sesión' };
const BIT_DONDE = { movimientos: 'Movimientos', recibos: 'Recibos', conteos: 'Conteos de ofrenda', arqueos: 'Arqueos', anulaciones: 'Anulaciones', adjuntos: 'Comprobantes adjuntos', personas: 'Personas', consentimientos: 'Avisos de datos', compromisos: 'Compromisos',
  obligaciones: 'Deudas', cuotas_obligacion: 'Cuotas de deudas', metas: 'Metas', acuerdos: 'Acuerdos', cierres: 'Cierres de mes', observaciones: 'Observaciones', observacion_respuestas: 'Respuestas a observaciones',
  cartola_lineas: 'Líneas de cartola', fondos: 'Fondos', custodias: 'Cajas y cuentas', categorias: 'Categorías', config: 'Configuración', sesion: 'Sesiones' };
const bit = () => (S.pg.bitacora ||= { p: 0, q: '', f: { mes: '', donde: '', quien: '' }, abierto: false });
const mesChile = t => new Date(t).toLocaleString('sv-SE', { timeZone: 'America/Santiago' }).slice(0, 7);
V.bitacora = () => {
  const e = bit(), g = pagina(S.logTotal, porPagina(innerWidth), e.p, true), filtrando = Object.values(e.f).some(Boolean);
  const opc = { mes: mesesEntre(S.logDesde || hoy().slice(0, 7), hoy().slice(0, 7)).map(m => [m, fmes(m)]), donde: Object.entries(BIT_DONDE).sort((a, b) => a[1].localeCompare(b[1], 'es')),
    quien: S.personas.filter(p => p.user_id).map(p => [p.id, p.nombre]).sort((a, b) => a[1].localeCompare(b[1], 'es')) };
  const defs = [{ k: 'mes', label: 'Mes', todos: 'Todos los meses' }, { k: 'donde', label: 'Dónde', todos: 'Todo' }, { k: 'quien', label: 'Quién', todos: 'Todas las personas' }];
  const filas = () => tbl(['N°', 'Fecha y hora', 'Quién', 'Acción', 'Dónde', 'Detalle'], S.log.map(b => ({ cells: [b.id, fts(b.ts), esc(b.persona_id ? pname(b.persona_id) : 'Sistema'), esc(BIT_ACCION[b.accion] || b.accion), esc(BIT_DONDE[b.tabla] || b.tabla),
    `<details><summary class="small">${esc(resumenBit(b)) || 'Ver el detalle'}</summary><pre class="small">${esc(JSON.stringify(b.datos, null, 1))}</pre><div class="small mut">Huella ${esc(String(b.hash || '').slice(0, 16))}…</div></details>`] })));
  return `<div class="row sp"><h2>Bitácora</h2><button class="sec" data-a="integridad">Verificar huellas</button></div>
  ${intro('Todo lo que se hace en la tesorería queda aquí, con su autor y su hora.', ['Registra altas, cambios, aprobaciones, anulaciones, cierres, ingresos al sistema y cambios de permisos.', 'En un cambio se guarda el valor anterior y el nuevo.', 'Cada registro está encadenado al anterior por su huella: nadie puede editarlo ni borrarlo sin que se note.'])}<div id="integ"></div>
  <div class="lista" data-lista="bitacora" tabindex="-1">${barraLista('bitacora', { rotulo: 'Filtrar la bitácora', defs, e, opc: d => opc[d.k] })}
  <div class="lista-c"${S.logCargando ? ' aria-busy="true"' : ''}>${S.logError ? `<div class="note"><p>No se pudo cargar la bitácora. ${esc(S.logError)}</p><button type="button" class="sec" data-a="bit-recargar">Volver a intentar</button></div>`
    : !S.logListo ? cargandoHtml('Cargando la bitácora…', 'empty')
    : `<p class="small mut">${S.logTotal === 1 ? '1 registro' : fnum(S.logTotal) + ' registros'}${filtrando ? ' con esos filtros' : ''}, del más nuevo al más antiguo.</p>`
      + (S.log.length ? pieLista('bitacora', g, S.logTotal, 'la bitácora', 'a') + filas() + pieLista('bitacora', g, S.logTotal, 'la bitácora', 'b')
        : `<div class="empty"><p>${filtrando ? 'Ningún registro coincide con esos filtros.' : 'Aún no hay registros.'}</p>${filtrando ? '<button type="button" class="sec" data-a="lista-limpiar" data-id="bitacora">Quitar filtros</button>' : ''}</div>`)}</div></div>`;
};
V.bitacora.after = () => {
  if (!S.logListo && !S.logCargando && !S.logError) { cargarBitacora(); return; }
  if (S.logFoco && S.logListo) { const { d, pos } = S.logFoco; S.logFoco = null; trasCambiarPagina('bitacora', d, pos, pagina(S.logTotal, porPagina(innerWidth), bit().p, true), S.logTotal, 'la bitácora'); }
};
// Lo que se lee de un registro sin abrirlo: qué cambió, quién entró o de qué trata. Nunca un identificador interno, que no le dice nada a nadie.
const resumenBit = b => { const d = b.datos || {}; return b.accion === 'UPDATE' ? Object.keys(d).join(', ') : b.accion === 'LOGIN' ? (d.email || '')
  : (d.glosa || d.nombre || d.descripcion || d.motivo || d.materia || d.texto || d.reunion || (d.periodo ? fmes(d.periodo) : '') || (d.folio != null ? 'Folio ' + d.folio : '')); };
async function cargarBitacora() {
  const e = bit(), n = porPagina(innerWidth), turno = S.logTurno = (S.logTurno || 0) + 1;
  S.logCargando = true; S.logError = null;
  try {
    if (!S.logDesde) { const { data } = await sb.from('bitacora').select('ts').order('id', { ascending: true }).limit(1); S.logDesde = data?.[0]?.ts ? mesChile(data[0].ts) : hoy().slice(0, 7); }
    let q = sb.from('bitacora').select('*', { count: 'exact' }).order('id', { ascending: false }).range(e.p * n, e.p * n + n - 1);
    if (e.f.donde) q = q.eq('tabla', e.f.donde);
    if (e.f.quien) q = q.eq('persona_id', e.f.quien);
    if (e.f.mes) { const [desde, hasta] = rangoMes(e.f.mes); q = q.gte('ts', desde).lt('ts', hasta); }
    const { data, error, count } = await q;
    if (turno !== S.logTurno) return;                    // llegó tarde la respuesta de una consulta anterior
    if (error) { if (e.p > 0) { e.p = 0; cargarBitacora(); return; } throw error; }   // la página pedida ya no existe: de vuelta a la primera
    S.log = data || []; S.logTotal = count ?? S.log.length; S.logListo = true;
  } catch (err) { if (turno === S.logTurno) { S.logError = errMsg(err); S.logFoco = null; } }
  finally { if (turno === S.logTurno) { S.logCargando = false; if (view() === 'bitacora') draw(); } }
}

/* ----- configuración ----- */
// Estatuto, art. 26 b): quién es el presidente, que aprueba lo que sale de la cuenta de la iglesia. Lo indica el administrador.
function presidenteCard(c) {
  const pres = c.presidente_id ? S.personas.find(p => p.id === c.presidente_id) : null, acu = S.acuerdos.find(a => a.id === c.presidente_acuerdo_id);
  const posibles = personasOpts(p => p.tipo === 'persona' && p.directorio && p.user_id && (p.roles || []).includes('aprobador')), acus = acuAsamblea();
  return `<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Presidente</h3>
  <p>${pres ? `<b>${esc(pres.nombre)}</b>${acu ? `, elegido en: ${esc(acuTxt(acu))}` : ''}.` : 'Aún no se indica quién es el presidente.'}</p>
  <p class="small mut">Según el estatuto (art. 26 b), el tesorero gira de la cuenta de la iglesia junto con el presidente. Por eso todo pago o retiro desde una cuenta de la iglesia lo aprueba el presidente. Si el pago es para él o su familia, lo aprueba otro aprobador, con el acuerdo.</p>
  ${posibles.length && acus.length ? `<form data-f="presidente"><div class="f2"><div><label>Presidente</label>${sel('persona', posibles, c.presidente_id || '', 'Elige…', true)}${ayuda('Aparecen quienes integran el directorio, tienen el rol de aprobador y ya entraron a la app.')}</div>
   <div><label>Acuerdo de la asamblea que lo eligió</label>${sel('acuerdo', acus, c.presidente_acuerdo_id || '', 'Elige…', true)}</div></div><button class="guardar">${pres ? 'Cambiar presidente' : 'Guardar presidente'}</button></form>`
  : `<p class="small">${!posibles.length ? 'Para indicarlo, su ficha debe decir que integra el directorio, tener el rol de aprobador y él debe haber entrado una vez a la app.' : 'Para indicarlo, registra primero en <a href="#acuerdos">Acuerdos</a> el acuerdo de la asamblea que lo eligió.'}</p>`}</div>`;
}
V.config = () => {
  const c = S.cfg;
  return `<h2>Configuración</h2>
  ${has('admin') ? `<div class="card"><h3 style="margin-top:0">Datos generales</h3><form data-f="config"><div class="f2"><div><label>Nombre de la iglesia</label><input name="iglesia" value="${esc(c.iglesia)}" required></div><div><label>RUT de la iglesia</label><input name="rut" value="${esc(c.rut || '')}"></div>
  <div><label>Inicio del registro oficial</label><input type="date" name="fecha_inicio" value="${esc(c.fecha_inicio || '')}">${ayuda('Desde ese día todo se registra aquí. Lo anterior entra como carga inicial.')}</div>
  ${PRINCIPAL ? `<div style="grid-column:1/-1"><label>Dirección web de la app</label><input value="${esc(PRINCIPAL)}" readonly aria-readonly="true"><input type="hidden" name="url" value="${esc(c.url_publica || '')}">${ayuda('La fija quien publica la app. Va en los enlaces que se comparten (el recibo que se verifica y la página pública de metas), y quien abra la app en otra dirección pasa a esta.')}</div></div>`
  : `<div style="grid-column:1/-1"><label>Dirección web de la app</label><input name="url" type="url" pattern="https://.+" title="La dirección debe empezar con https://" inputmode="url" autocapitalize="none" spellcheck="false" value="${esc(c.url_publica || '')}" placeholder="${esc(urlBase())}">${ayuda(`Es la dirección donde se abre esta app. Va en los enlaces que se comparten (el recibo que se verifica y la página pública de metas), para que abran desde cualquier teléfono. Si queda vacía, se usa ${urlBase()}`)}
  ${(c.url_publica || '') !== urlBase() ? `<button type="button" class="lnk" data-a="usar-url">Usar la dirección de esta pantalla</button>` : ''}</div></div>`}
  <fieldset class="grupo"><legend>Reglas de control</legend><p class="small mut" style="margin:0">Estos valores los decide el directorio.</p>
  <div class="f2"><div><label>Egresos sin aprobación hasta</label><input name="tope" inputmode="numeric" value="${esc(c.tope_sin_aprobacion)}">${ayuda('Con 0, todo egreso lo aprueba otra persona. El tope de cada aprobador se fija en su ficha.')}</div>
  <div><label>Días para registrar sin marca de tardío</label><input name="plazo" type="number" min="0" max="90" step="1" required inputmode="numeric" value="${esc(c.plazo_registro_dias)}">${ayuda('Lo que se registre después de ese plazo queda marcado como tardío.')}</div>
  <div><label>Días para cerrar el mes anterior</label><input name="gracia" type="number" min="0" max="60" step="1" required inputmode="numeric" value="${esc(c.dias_gracia_cierre)}">${ayuda('Pasado ese día del mes siguiente, Inicio avisa que el cierre está atrasado.')}</div></div>
  <label class="chk"><input type="checkbox" name="mfa" ${c.exigir_2fa ? 'checked' : ''}> Exigir segundo factor a quien registra o aprueba</label>${ayuda('Márcalo cuando todas esas personas ya lo tengan activo en Mi cuenta.')}</fieldset>
  <button class="guardar">Guardar configuración</button></form></div>
  ${presidenteCard(c)}
  <div class="card" style="margin-top:16px"><h3 style="margin-top:0">Revisión de seguridad</h3><p class="small mut">Lo que depende de la configuración de Supabase o de cada persona. Esta lista solo informa.</p><ul class="pasos estado" id="seg-box"><li class="mut">Revisando…</li></ul></div>` : ''}
  <div class="grid" style="margin-top:16px"><div class="card"><div class="row sp"><h3 style="margin:0">Custodias</h3><button class="sec" data-a="m" data-id="custodia">Agregar</button></div>${tbl(['Nombre', 'Tipo', 'Responsable', ''], S.custodias.map(x => ({ cells: [esc(x.nombre) + (x.activo ? '' : ' ' + tag('Inactiva', 't-gr')), esc(CUSTODIA_T[x.tipo]), esc(x.responsable_id ? pname(x.responsable_id) : ''), `<button class="lnk" data-a="m" data-id="custodia:${x.id}">Editar</button>`] })), 'Sin custodias.')}</div>
  <div class="card"><div class="row sp"><h3 style="margin:0">Fondos</h3>${has('admin') ? '<button class="sec" data-a="m" data-id="fondo">Agregar</button>' : ''}</div>${tbl(['Fondo', 'Secretario registra', ''], S.fondos.map(f => ({ cells: [esc(f.nombre) + (f.activo ? '' : ' ' + tag('Inactivo', 't-gr')), f.permite_secretario ? 'Sí' : 'No', has('admin') ? `<button class="lnk" data-a="m" data-id="fondo:${f.id}">Editar</button>` : ''] })))}</div></div>
  <div class="card" style="margin-top:16px"><div class="row sp"><h3 style="margin:0">Categorías</h3><button class="sec" data-a="m" data-id="categoria">Agregar</button></div>${lista('categorias', S.cats.filter(x => x.clave !== 'saldo_apertura'), { que: 'categorías', buscar: 'Nombre de la categoría', texto: x => x.nombre + ' ' + TIPOS[x.tipo], filtros: [fSel('tipo', 'Tipo', TIPOS, (x, v) => x.tipo === v)],
    pinta: fs => tbl(['Tipo', 'Nombre', 'Marcas', ''], fs.map(x => ({ cells: [TIPOS[x.tipo], esc(x.nombre) + (x.activo ? '' : ' ' + tag('Inactiva', 't-gr')), [x.entrega && tag('Entrega con destinatario', 't-pe'), x.posible_renta && tag('Posible renta', 't-pe')].filter(Boolean).join(' '), `<button class="lnk" data-a="m" data-id="categoria:${x.id}">Editar</button>`] }))) })}</div>
  ${has('tesorero') ? `<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Carga inicial</h3>${c.historia_cerrada ? '<p>La carga histórica está cerrada.</p>' : `${intro('Lo que había antes del inicio del registro oficial se carga una sola vez.', ['Primero, el saldo de apertura de cada fondo, con fecha anterior a su historia.', 'Después, la historia de la planilla de auditoría. Queda marcada como importada y no se edita.', 'La cierra, desde Por aprobar, un aprobador distinto de quien la cargó.'])}
   <div class="row"><button class="sec" data-a="m" data-id="apertura">Cargar saldo de apertura</button><button class="sec" data-a="m" data-id="historia">Importar historia (CSV o Excel)</button>${has('aprobador') ? '<button class="warn" data-a="cerrar-historia">Cerrar carga histórica</button>' : ''}</div>`}
   <p class="small">${S.movs.filter(m => m.origen === 'apertura').length} saldos de apertura · ${S.movs.filter(m => m.origen === 'importado').length} movimientos importados</p>
   ${S.movs.some(m => m.origen === 'importado' && m.folio_original) ? `<div class="row"><button class="sec" data-a="m" data-id="comprobantes">${ico('adjuntar')}<span>Subir comprobantes de la carga</span></button></div>` : ''}</div>` : ''}`;
};

/* ----- balance anual (estatuto: art. 26 f y art. 30) ----- */
// El balance general del año que el tesorero presenta en enero a la Comisión Revisora de Cuentas. Lo calcula la base (balance_anual).
V.balance = () => {
  const hoyA = +hoy().slice(0, 4), y = S.balAnio ||= hoyA - (hoy().slice(5, 7) === '01' ? 1 : 0), b = S.bal?.anio === y ? S.bal : null, d = b?.data;
  const primero = +S.movs.reduce((m, x) => x.fecha < m ? x.fecha : m, hoy()).slice(0, 4), anios = []; for (let a = hoyA; a >= Math.max(2000, primero); a--) anios.push(a);
  const terminados = y < hoyA ? 12 : +hoy().slice(5, 7) - 1, c = d?.control || {};
  const li = (ok, t) => `<li><span class="${ok ? 'ok' : 'no'}">${ok ? 'Bien' : 'Revisar'}</span><span>${esc(t)}</span></li>`;
  return `<div class="row sp no-print"><h2 style="margin:0">Balance anual</h2><div class="row"><label for="ba" style="margin:0">Año</label><select id="ba" data-balanio="1" style="width:auto">${opts(anios.map(a => [a, a]), y)}</select><button class="sec" data-a="imprimir">Imprimir o guardar PDF</button></div></div>
  <p class="mut no-print">Para la Comisión Revisora de Cuentas y la asamblea anual. Se calcula desde los movimientos, igual que el cierre de cada mes.</p>
  ${!d ? (b?.err ? `<p class="mut" role="status">${esc(b.err)}</p>` : cargandoHtml('Calculando el balance…')) : `
  <div class="only-print"><img src="marca/logo-horizontal-negro.png" alt="" width="180" height="58"><p class="h-imp">${esc(d.iglesia || '')}${d.rut ? ' · RUT ' + esc(d.rut) : ''} · Balance de tesorería ${d.anio}</p></div>
  <p class="small mut">Del ${fdate(d.desde)} al ${fdate(d.hasta)} · calculado el ${fts(d.generado_at)}</p>
  <div class="grid">${d.fondos.map(f => `<div class="card"><h3 style="margin-top:0">${esc(f.fondo)}</h3><dl class="dl"><dt>Saldo inicial</dt><dd>${sclp(f.inicial)}</dd><dt>Entradas</dt><dd style="color:var(--ok)">+${clp(f.entradas)}</dd><dt>Salidas</dt><dd style="color:var(--alerta)">−${clp(f.salidas)}</dd><dt>Saldo final</dt><dd class="tot">${sclp(f.final)}</dd></dl>
    ${f.conceptos.length ? tbl(['Concepto', '$Registros', '$Total'], f.conceptos.map(x => ({ cells: [esc(x.concepto), x.registros, `<span style="color:${x.total < 0 ? 'var(--alerta)' : 'var(--ok)'}">${sclp(x.total)}</span>`] }))) : '<p class="small mut">Sin movimientos en el año.</p>'}</div>`).join('')}</div>
  <h3>Dónde está el dinero al cierre</h3>${tbl(['Custodia', 'Tipo', '$Saldo'], d.custodias.map(x => ({ cells: [esc(x.custodia), esc(CUSTODIA_T[x.tipo] || x.tipo), sclp(x.final)] })), 'No hay custodias registradas.')}
  ${d.obligaciones.length ? `<h3>Deudas</h3>${tbl(['Obligación', 'Acuerdo de asamblea', '$Monto original', '$Pagado en el año', '$Saldo actual'], d.obligaciones.map(o => ({ cells: [esc(o.nombre), o.acuerdo ? esc(o.acuerdo) : ['prestamo', 'hipoteca'].includes(o.tipo) ? tag('Falta', 't-pe') : 'No lo necesita', clp(o.monto), clp(o.pagado_en_el_anio), clp(o.saldo)] })))}` : ''}
  ${d.inventario && (d.inventario.bienes || d.inventario.bajas?.length) ? `<h3>Inventario</h3><dl class="dl"><dt>Bienes en uso al cierre</dt><dd>${fnum(d.inventario.bienes)}</dd><dt>Valor anotado</dt><dd>${clp(d.inventario.valor)}${d.inventario.sin_valor ? ` (${fnum(d.inventario.sin_valor)} sin valor anotado)` : ''}</dd><dt>Llegaron en el año</dt><dd>${fnum(d.inventario.altas)}</dd></dl>
   ${d.inventario.bajas.length ? tbl(['N°', 'Dado de baja', 'Fecha', 'Motivo', '$Valor'], d.inventario.bajas.map(b => ({ cells: [fol('B', b.folio), esc(b.nombre), fdate(b.fecha), esc(b.motivo), b.valor == null ? '—' : clp(b.valor)] }))) : '<p class="small mut">No hubo bajas en el año.</p>'}
   <p class="small mut no-print">El detalle de cada bien está en <a href="#inventario">Inventario</a>.</p>` : ''}
  <h3>Control del año</h3><ul class="pasos estado">${li(c.meses_cerrados >= terminados, `${c.meses_cerrados} de ${terminados} meses terminados están cerrados`)}${li(!c.sin_comprobante, `${c.sin_comprobante} movimiento(s) sin comprobante, de ${c.movimientos}`)}${li(!c.por_aprobar, `${c.por_aprobar} movimiento(s) por aprobar`)}${li(!c.observaciones_abiertas, `${c.observaciones_abiertas} observación(es) de la comisión sin aclarar`)}<li><span class="mut">Dato</span><span>${c.anulados} movimiento(s) anulados en el año (no suman)</span></li></ul>
  <div class="only-print firmas"><div>Tesorero</div><div>Comisión Revisora de Cuentas</div><div>Comisión Revisora de Cuentas</div></div>`}`;
};
V.balance.after = async () => {
  const y = S.balAnio; if (S.bal?.anio === y) return; const b = S.bal = { anio: y };
  try { b.data = await rpc('balance_anual', { p_anio: y }); } catch (e) { b.err = errMsg(e); }
  if (S.bal === b && view() === 'balance') draw();
};

// S17: lo que depende de la configuración de Supabase o de cada persona, y que la base no puede imponer por sí sola. Solo informa.
async function revisarSeguridad() {
  if (S.seg && Date.now() - S.seg.at < 300000) return S.seg;
  const r = { at: Date.now(), registro: null, mfa: null };
  try { const x = await fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: SUPABASE_ANON_KEY }, cache: 'no-store' }); if (x.ok) { const j = await x.json(); if (typeof j.disable_signup === 'boolean') r.registro = j.disable_signup ? 'cerrado' : 'abierto'; } } catch { }
  try { const { data } = await sb.auth.mfa.listFactors(); r.mfa = (data?.totp || []).some(f => f.status === 'verified'); } catch { }
  return (S.seg = r);
}
V.config.after = async () => {
  const box = $('#seg-box'); if (!box || box.dataset.ok) return; box.dataset.ok = 1;
  const r = await revisarSeguridad(); if (!document.contains(box)) return;
  const li = (ok, t, d, rotulo) => `<li><span class="${ok === true ? 'ok' : ok === false ? 'no' : 'mut'}">${rotulo || (ok === true ? 'Bien' : ok === false ? 'Revisar' : 'Sin dato')}</span><span>${esc(t)}${d ? `<br><span class="small mut">${esc(d)}</span>` : ''}</span></li>`;
  const sinUsuario = S.personas.filter(p => p.activo && p.roles.length && !p.user_id).length;
  box.innerHTML = [
    li(r.registro === 'cerrado' ? true : r.registro === 'abierto' ? false : null, 'Registro público de usuarios: ' + (r.registro === 'cerrado' ? 'desactivado' : r.registro === 'abierto' ? 'abierto' : 'no se pudo consultar'),
      r.registro === 'abierto' ? 'Cualquiera puede crear una cuenta, incluso con el correo de alguien que aún no entra. Desactívalo en Supabase: Authentication → Sign In / Providers → «Allow new users to sign up».' : r.registro ? '' : 'Revísalo en Supabase: Authentication → Sign In / Providers. Debe estar desactivado.'),
    li(!!S.cfg.exigir_2fa, 'Segundo factor exigido a quien registra o aprueba', S.cfg.exigir_2fa ? '' : 'Márcalo en Datos generales cuando todas esas personas lo tengan activo.'),
    li(r.mfa, 'Tu propio segundo factor', r.mfa === false ? 'Actívalo en Mi cuenta.' : ''),
    li(!sinUsuario, sinUsuario ? `${sinUsuario} persona(s) con rol todavía no entran por primera vez` : 'Todas las personas con rol ya entraron con su usuario', sinUsuario ? 'La cuenta se vincula por el correo en el primer ingreso. Envíales la invitación desde su ficha, en Personas, y pídeles entrar pronto.' : ''),
    li(!S.esquemaAtras, S.esquemaAtras ? 'La base de datos está en una versión anterior a la app' : 'La base de datos está en la versión que la app necesita', S.esquemaAtras ? 'Vuelve a ejecutar supabase/schema.sql en el editor SQL de Supabase.' : ''),
    li(null, `La sesión se cierra sola tras ${INACTIVIDAD_MIN} minutos sin uso`, '', 'Dato')
  ].join('');
};

/* ----- mi cuenta ----- */
V.cuenta = () => `<h2>Mi cuenta</h2><div class="grid"><div class="card"><h3 style="margin-top:0">Contraseña</h3><form data-f="newpass"><label for="np2">Contraseña nueva</label><input id="np2" name="p" type="password" minlength="10" maxlength="72" required autocomplete="new-password" aria-describedby="np2-ay"><p class="small mut" id="np2-ay">Al menos 10 caracteres. Una frase de varias palabras es más segura y más fácil de recordar.</p><button style="margin-top:12px">Cambiar contraseña</button></form></div>
  <div class="card"><h3 style="margin-top:0">Segundo factor</h3><div id="mfa-box">${cargandoHtml()}</div></div>${tusDatos()}</div>`;
function tusDatos() {
  const p = me(), u = p && ultimaRespuesta(p.id);
  if (!p || p.tipo !== 'persona' || !u || u.decision !== 'acepta') return '';
  return `<div class="card" id="datos-box"><h3 style="margin-top:0">Tus datos</h3><p>Aceptaste el aviso de datos (versión ${esc(u.version)}) el ${esc(fts(u.created_at))}.</p>${leyesAviso()}${detalleAviso()}
  ${S.retirando ? `<p><b>¿Retirar tu autorización?</b> No podrás usar tu cuenta hasta aceptar de nuevo, y tesorería hablará contigo para retirar tus datos. Los montos quedan sin tu nombre.</p>
    <div class="row"><button class="sec" data-a="datos-retirar-si">Sí, retirar</button><button data-a="datos-retirar-no">Volver</button></div>`
    : `<button class="sec" data-a="datos-retirar">Retirar mi autorización</button>`}</div>`;
}
V.cuenta.after = async () => {
  const box = $('#mfa-box'); if (!box || box.dataset.ok) return; box.dataset.ok = 1;
  try {
    const { data } = await sb.auth.mfa.listFactors(); const v = (data?.totp || []).filter(f => f.status === 'verified');
    box.innerHTML = v.length ? `<p>${tag('Activo', 't-ok')} Tu cuenta pide un código de tu aplicación de autenticación al entrar.</p>` : `<p>Quienes registran o aprueban deben activar un segundo factor. Usa una aplicación como Google Authenticator o Microsoft Authenticator.</p><button data-a="mfa-enroll">Activar segundo factor</button>`;
  } catch (e) { box.innerHTML = `<p class="mut">${esc(errMsg(e))}</p>`; }
};

/* ----- aportante ----- */
V.mios = () => {
  const ec = S.ec; if (!ec) return cargandoHtml('Cargando tus aportes…');
  return `<h2>Mis aportes</h2><p class="mut" style="margin-top:0">${esc(ec.persona)} · solo tú y tesorería ven esta información.</p>
  ${bienvenida()}
  ${(S.entregas || []).length ? `<div class="note"><b>Tesorería registró una entrega a tu nombre.</b> Confirma solo si ya recibiste el dinero.${S.entregas.map(x => `<div class="row sp" style="margin-top:8px"><span>${fdate(x.fecha)} · ${esc(x.glosa)} · <b>${clp(x.monto)}</b></span><button data-a="entrega-usuario" data-id="${esc(x.id)}">Confirmo que lo recibí</button></div>`).join('')}</div>` : ''}
  <section data-t="aportes"><h3>Compromisos</h3>${tbl(['Fondo', 'Tu compromiso', 'Desde', '$Lo que has aportado'], (ec.compromisos || []).map(c => ({ cells: [esc(c.fondo), clp(c.cuota) + ' ' + esc(PERIODIC[c.periodicidad].toLowerCase()), fdate(c.inicio), clp(c.pagado)] })), 'No tienes compromisos registrados.')}
  <p class="small mut">Gracias por tu aporte. Si ves algún dato que no calza, avísale a tesorería.</p></section>
  <h3>Recibos</h3>${lista('mis-recibos', ec.recibos || [], { que: 'tus recibos', buscar: 'Folio, concepto o mes', texto: r => [fol('R', r.folio), r.clase === 'cuota' ? 'Cuota ' + (r.periodo ? fmes(r.periodo) : '') : 'Aporte', MEDIOS[r.medio], fdate(r.fecha)].join(' '),
    pinta: fs => tbl(['Folio', 'Fecha', 'Concepto', 'Medio', 'Estado', '$Monto', ''], fs.map(r => ({ cells: [fol('R', r.folio), fdate(r.fecha), r.clase === 'cuota' ? 'Cuota ' + esc(r.periodo ? fmes(r.periodo) : '') : 'Aporte', esc(MEDIOS[r.medio]), est(r.estado), clp(r.monto), `<a href="#v=${esc(r.codigo)}">Verificar</a>`] })), 'Aún no tienes recibos.') })}`;
};

/* =========================== modales =========================== */
const MODALS = {};
const sel = (name, o, v, blank, req) => `<select name="${name}" ${req ? 'required' : ''}>${opts(o, v, blank)}</select>`;
const personasOpts = (filtro = () => true) => S.personas.filter(p => p.activo && !p.anonimizado && filtro(p)).map(p => [p.id, p.nombre + (p.cargo ? ' · ' + p.cargo : '')]);
const custOpts = (tipos) => S.custodias.filter(c => c.activo && (!tipos || tipos.includes(c.tipo))).map(c => [c.id, c.nombre]);
// Estatuto, art. 26 b): lo que sale de una cuenta de la iglesia lo aprueba el presidente (misma regla que _gira_cuenta_iglesia en la base).
const giraIglesia = m => ['egreso', 'traspaso'].includes(m.tipo) && S.custodias.find(c => c.id === m.custodia_id)?.tipo === 'cuenta_iglesia'
  && !(m.acuerdo_id && S.cats.find(c => c.id === m.categoria_id)?.entrega);
const familiaDe = id => { const p = S.personas.find(x => x.id === id); return p ? (p.familia_id || p.id) : id; };
const mismaFamilia = (a, b) => !!a && !!b && familiaDe(a) === familiaDe(b);
// Si el pago es para el presidente o su familia, no lo aprueba él: lo aprueba otro aprobador.
const apruebaPresidente = m => giraIglesia(m) && !mismaFamilia(S.cfg.presidente_id, m.persona_id);
const acuAsamblea = () => S.acuerdos.filter(a => a.organo === 'asamblea').map(a => [a.id, acuTxt(a).slice(0, 90)]);
// Estatuto, art. 22 d) y e): un préstamo o una hipoteca necesitan acuerdo de la asamblea.
const pideAsamblea = o => ['prestamo', 'hipoteca'].includes(o.tipo);
const acuOpts = fecha => S.acuerdos.filter(a => (!fecha || (a.fecha <= fecha && (!a.vigente_hasta || a.vigente_hasta >= fecha)))).map(a => [a.id, acuTxt(a).slice(0, 90)]);

MODALS['mov-nuevo'] = (arg, m) => {
  const [k, id] = (arg || '').split(':'); const cu = k === 'cuota' ? S.cuotas.find(c => c.id === id) : null; const ob = cu ? S.obligs.find(o => o.id === cu.obligacion_id) : k === 'obligacion' ? S.obligs.find(o => o.id === id) : null;
  const orig = k === 'corrige' || k === 'ajuste' ? S.movs.find(x => x.id === id) : null, lin = m.linea = lineaDe(arg);
  if (k === 'linea' && !lin) return '<h2>Registrar ofrenda</h2><div class="empty">Esta línea de la cartola ya no está pendiente.</div>';
  const tipo = lin ? 'ingreso' : m.tipo || (k === 'ajuste' ? 'ajuste' : orig ? orig.tipo : 'egreso');
  const fondos = S.fondos.filter(f => f.activo && (has('tesorero') || f.permite_secretario));
  const fondo = m.fondo ?? (orig ? orig.fondo_id : ob ? ob.fondo_id : lin ? fondos.find(f => f.clave === 'general')?.id : fondos[0]?.id);
  const cats = S.cats.filter(c => c.activo && c.tipo === (tipo === 'ingreso' ? 'ingreso' : 'egreso') && c.clave !== 'saldo_apertura');
  const catDef = orig?.categoria_id ?? (ob ? S.cats.find(c => c.clave === (ob.tipo === 'hipoteca' ? 'cuota_hipoteca' : 'abono_prestamo'))?.id : lin ? S.cats.find(c => c.clave === 'ofrenda_culto')?.id : '');
  const aviso = tipo === 'egreso' ? 'Queda por aprobar por otra persona si supera el tope, si el pago es a alguien del directorio o a un familiar, o si es para ti.' : tipo === 'traspaso' ? 'Un traspaso entre fondos necesita la aprobación de otra persona.' : tipo === 'ajuste' ? 'El ajuste necesita la aprobación de otra persona.' : '';
  m.form = true;
  return `<h2>${k === 'ajuste' ? 'Ajuste a un mes cerrado' : orig ? 'Registrar de nuevo (corrección)' : cu ? 'Pago de cuota' : ob ? 'Abono a una deuda' : lin ? 'Registrar ofrenda' : 'Registrar movimiento'}</h2>
  ${orig ? `<div class="note">${k === 'ajuste' ? 'El original está en un mes cerrado: el ajuste se fecha en el mes abierto y apunta al original.' : 'El nuevo registro apunta al movimiento anulado.'} Original: ${fol('M', orig.folio)} · ${fdate(orig.fecha)} · ${esc(orig.glosa)} · ${clp(orig.monto)}</div>` : ''}
  ${cu ? `<div class="note ok">${esc(ob.nombre)}: cuota ${cu.numero}, vence el ${fdate(cu.vencimiento)}, ${clp(cu.monto)}</div>` : ob ? `<div class="note ok">${esc(ob.nombre)}: falta pagar ${clp(saldoOblig(ob))}</div>` : ''}
  <form data-f="mov" data-id="${esc(arg || '')}">${lin ? notaLinea(lin) + `<input type="hidden" name="medio" value="transferencia"><input type="hidden" name="monto" value="${esc(lin.monto)}">` : ''}
  <fieldset class="grupo"><legend>Qué se registra</legend>
  ${orig || ob || lin ? `<input type="hidden" name="tipo" value="${tipo}">` : `<div class="seg" role="group" aria-label="Tipo de movimiento">${Object.entries(TIPOS).filter(([t]) => t !== 'ajuste').map(([t, n]) => `<label class="chk"><input type="radio" name="tipo" value="${t}" ${t === tipo ? 'checked' : ''} data-dyn="tipo"> ${n}</label>`).join('')}</div>`}
  <div class="f2"><div><label>Fondo</label>${sel('fondo', fondos.map(f => [f.id, f.nombre]), fondo, null, true)}</div>
  ${tipo === 'traspaso' ? `<div><label>Fondo de destino</label>${sel('fondo_destino', S.fondos.filter(f => f.activo).map(f => [f.id, f.nombre]), fondo)}</div>` : `<div><label>Categoría</label>${sel('categoria', cats.map(c => [c.id, c.nombre]), catDef, tipo === 'ajuste' ? 'Sin categoría' : 'Elige…', tipo !== 'ajuste')}</div>`}
  ${lin ? '' : `<div><label>Monto</label><input name="monto" inputmode="numeric" required value="${orig && k !== 'ajuste' ? orig.monto : cu ? cu.monto - cu.pagado : ''}"></div>`}
  ${tipo === 'ajuste' ? `<div><label>El ajuste</label>${sel('signo', { '-1': 'Resta al saldo', '1': 'Suma al saldo' }, '-1')}</div>` : ''}</div>
  <label>Glosa</label><input name="glosa" required minlength="3" value="${esc(orig ? (k === 'ajuste' ? 'Ajuste a ' + fol('M', orig.folio) + ': ' : '') + orig.glosa : cu ? `Cuota ${cu.numero} ${ob.nombre}` : ob ? `Abono ${ob.nombre}` : lin ? 'Ofrenda por transferencia' + (lin.documento ? ' · operación ' + lin.documento : '') : '')}" placeholder="Qué se pagó o recibió">${lin ? '<p class="ayuda">La glosa la ve todo el equipo de tesorería: no escribas aquí el nombre de quien dio la ofrenda.</p>' : ''}</fieldset>
  ${lin ? '' : `<fieldset class="grupo"><legend>Cuándo y cómo</legend>
  <div class="f2"><div><label>Fecha del hecho</label><input type="date" name="fecha" required value="${hoy()}" max="${hoy()}"></div>
  <div><label>Medio de pago</label>${sel('medio', MEDIOS, orig?.medio || 'efectivo')}</div>
  <div><label>${tipo === 'ingreso' ? 'Dónde quedó el dinero' : 'Desde dónde salió'}</label>${sel('custodia', custOpts(), orig?.custodia_id, 'Elige…', true)}</div>
  ${tipo === 'traspaso' ? `<div><label>Custodia de destino</label>${sel('custodia_destino', custOpts(), '', 'La misma')}</div>` : ''}</div></fieldset>`}
  ${tipo !== 'traspaso' && !lin ? `<fieldset class="grupo"><legend>${tipo === 'ingreso' ? 'Quién paga y comprobante' : 'A quién y con qué respaldo'}</legend>
  <div class="f2"><div><label>${tipo === 'ingreso' ? 'Quién paga' : 'Beneficiario'}</label>${sel('persona', personasOpts(), orig?.persona_id || ob?.persona_id || '', tipo === 'ingreso' ? 'No se registra' : 'Ninguno')}</div>
  ${tipo === 'egreso' || tipo === 'ajuste' ? `<div><label>Acuerdo que lo respalda</label>${sel('acuerdo', acuOpts(), orig?.acuerdo_id || '', 'Ninguno')}</div>` : ''}</div>
  <p class="ayuda" id="aviso-persona" role="status"></p>
  ${tipo === 'ingreso' || tipo === 'egreso' ? fileIn(tipo === 'egreso' ? 'boleta' : 'comprobante_transferencia') : ''}</fieldset>` : ''}
  <p class="ayuda">La fecha de registro la pone el servidor. ${aviso}</p>
  <button class="guardar">${cu ? 'Registrar pago' : ob ? 'Registrar abono' : lin ? 'Registrar ofrenda' : 'Registrar movimiento'}</button></form>`;
};
MODALS['mov'] = id => {
  const m = S.movs.find(x => x.id === id); if (!m) return null;
  const an = S.anuls.filter(a => a.entidad === 'movimiento' && a.registro === m.id), anP = an.find(a => a.estado === 'solicitada');
  const corr = S.movs.filter(x => x.corrige_id === m.id), a = acu(m.acuerdo_id), cerr = cerrado(m.fecha);
  const obs = S.obs.filter(o => o.entidad === 'movimiento' && o.referencia === fol('M', m.folio));
  const puedeEditar = has('tesorero') || (has('secretario') && S.fondos.find(f => f.id === m.fondo_id)?.permite_secretario);
  return `<h2>${fol('M', m.folio)} · ${esc(m.categoria || TIPOS[m.tipo])}</h2><div class="row">${est(m.estado)}${m.tardio ? tag('Registro tardío', 't-pe') : ''}${m.origen !== 'manual' ? tag({ conteo: 'Desde conteo', recibo: 'Desde recibo', importado: 'Historia importada', apertura: 'Saldo de apertura' }[m.origen], 't-gr') : ''}${m.conciliado ? tag('Conciliado', 't-ok') : ''}</div>
  <dl class="dl"><dt>Tipo</dt><dd>${TIPOS[m.tipo]}${m.tipo === 'ajuste' ? (m.signo > 0 ? ' (suma)' : ' (resta)') : ''}</dd><dt>Monto</dt><dd class="tot">${clp(m.monto)}</dd><dt>Fondo</dt><dd>${esc(m.fondo)}${m.tipo === 'traspaso' ? ' → ' + esc(m.fondo_destino || m.fondo) : ''}</dd>
  <dt>Custodia</dt><dd>${esc(m.custodia || 'Sin custodia (historia)')}${m.tipo === 'traspaso' ? ' → ' + esc(m.custodia_destino || m.custodia) : ''}</dd><dt>Medio</dt><dd>${esc(MEDIOS[m.medio])}</dd>
  <dt>Fecha del hecho</dt><dd>${fdate(m.fecha)}</dd><dt>Fecha de registro</dt><dd>${fts(m.registrado_at)} (servidor, hora de Chile)</dd>
  ${m.persona ? `<dt>${m.tipo === 'ingreso' ? 'Pagador' : 'Beneficiario'}</dt><dd>${esc(m.persona)}</dd>` : ''}<dt>Glosa</dt><dd>${esc(m.glosa)}</dd>
  <dt>Registró</dt><dd>${esc(m.registrado_por)}</dd>${m.aprobado_por ? `<dt>${m.estado === 'rechazado' ? 'Rechazó' : 'Aprobó'}</dt><dd>${esc(m.aprobador)} · ${fts(m.aprobado_at)}${m.nota_aprobacion ? ' · ' + esc(m.nota_aprobacion) : ''}</dd>` : ''}
  ${a ? `<dt>Acuerdo</dt><dd>${esc(acuTxt(a))}</dd>` : ''}${m.corrige_id ? `<dt>Corrige a</dt><dd><button class="lnk" data-a="m" data-id="mov:${esc(m.corrige_id)}">${fol('M', S.movs.find(x => x.id === m.corrige_id)?.folio)}</button></dd>` : ''}
  ${corr.length ? `<dt>Corregido por</dt><dd>${corr.map(x => `<button class="lnk" data-a="m" data-id="mov:${esc(x.id)}">${fol('M', x.folio)}</button>`).join(' ')}</dd>` : ''}
  ${m.conteo_id ? `<dt>Conteo</dt><dd><button class="lnk" data-a="m" data-id="conteo:${esc(m.conteo_id)}">${fol('C', S.conteos.find(c => c.id === m.conteo_id)?.folio)}</button></dd>` : ''}
  ${m.recibo_id && veAportes() ? `<dt>Recibo</dt><dd><button class="lnk" data-a="m" data-id="recibo:${esc(m.recibo_id)}">${fol('R', S.recibos.find(r => r.id === m.recibo_id)?.folio)}</button></dd>` : ''}
  ${m.folio_original ? `<dt>Folio original</dt><dd>${esc(m.folio_original)}</dd>` : ''}
  ${m.entrega_estado ? `<dt>Entrega</dt><dd>${m.entrega_estado === 'confirmada' ? `${tag('Confirmada', 't-ok')} ${esc({ usuario: 'con su usuario', firma: 'con firma en pantalla', foto: 'con foto del recibo firmado', enlace: 'con enlace a su teléfono' }[m.entrega_via])} · ${fts(m.entrega_confirmada_at)}` : tag('Por confirmar por quien recibe', 't-pe')}${m.entrega_nota ? ' · ' + esc(m.entrega_nota) : ''}</dd>` : ''}
  ${m.justificacion ? `<dt>Justificación</dt><dd>${esc(m.justificacion)} (${esc(pname(m.justificado_por))})</dd>` : ''}
  ${an.map(x => `<dt>Anulación</dt><dd>${est(x.estado)} ${esc(x.motivo)} · pidió ${esc(pname(x.solicitado_por))}${x.resuelto_por ? ' · resolvió ' + esc(pname(x.resuelto_por)) : ''}</dd>`).join('')}</dl>
  <h3>Comprobantes</h3>${atts(adjDe('movimiento', m.id))}
  ${obs.length ? `<h3>Observaciones</h3>${obs.map(o => `<p>${est(o.estado)} ${esc(o.texto)}</p>`).join('')}` : ''}
  <div class="row no-print" style="margin-top:14px">
   ${m.estado === 'por_aprobar' && apruebaPresidente(m) ? `<p class="small" style="flex-basis:100%;margin:0">Sale de la cuenta de la iglesia: lo aprueba ${S.cfg.presidente_id ? `el presidente, ${esc(pname(S.cfg.presidente_id))}` : 'el presidente, y aún falta indicar quién es en Ajustes'} (estatuto, art. 26 b).</p>` : ''}
   ${m.estado === 'por_aprobar' && has('aprobador') && m.created_by !== me().id && (!apruebaPresidente(m) || S.cfg.presidente_id === me().id) ? `<button data-a="aprobar" data-id="${esc(m.id)}">Aprobar</button><button class="sec" data-a="m" data-id="rechazar:${esc(m.id)}">Rechazar</button>` : ''}
   ${cuenta(m) && puedeEditar ? `<button class="sec" data-a="m" data-id="adjuntar:movimiento:${esc(m.id)}">Adjuntar comprobante</button>` : ''}
   ${m.entrega_estado === 'por_confirmar' && cuenta(m) && m.persona_id === me().id ? `<button data-a="entrega-usuario" data-id="${esc(m.id)}">Confirmo que lo recibí</button>` : ''}
   ${m.entrega_estado === 'por_confirmar' && cuenta(m) && has('tesorero', 'secretario') ? `<button class="sec" data-a="m" data-id="firma:${esc(m.id)}">Firma en pantalla</button><button class="sec" data-a="m" data-id="entrega-foto:${esc(m.id)}">Foto del recibo firmado</button><button class="sec" data-a="entrega-enlace" data-id="${esc(m.id)}">Enviar enlace a su teléfono</button>` : ''}
   ${cuenta(m) && !m.acuerdo_id && m.tipo === 'egreso' && has('tesorero', 'secretario') ? `<button class="sec" data-a="m" data-id="asignar-acuerdo:${esc(m.id)}">Asignar acuerdo</button>` : ''}
   ${cuenta(m) && !cerr && has('tesorero') && (!m.con_respaldo || m.entrega_estado === 'por_confirmar') && !m.justificacion ? `<button class="sec" data-a="m" data-id="justificar:${esc(m.id)}">Justificar pendiente</button>` : ''}
   ${cuenta(m) && !cerr && m.origen === 'manual' && !anP && puedeEditar ? `<button class="warn" data-a="m" data-id="anular:movimiento:${esc(m.id)}">Pedir anulación</button>` : ''}
   ${m.estado === 'anulado' && !cerr && puedeEditar && !corr.length ? `<button data-a="m" data-id="mov-nuevo:corrige:${esc(m.id)}">Registrar de nuevo</button>` : ''}
   ${cerr && cuenta(m) && has('tesorero') ? `<button class="sec" data-a="m" data-id="mov-nuevo:ajuste:${esc(m.id)}">Registrar ajuste</button>` : ''}
   ${has('revisor') ? `<button class="sec" data-a="m" data-id="obs-nueva:movimiento:${fol('M', m.folio)}">Observar</button>` : ''}</div>
  ${cerr ? '<p class="small mut">Este mes está cerrado: el movimiento ya no cambia. Para corregir se registra un ajuste con fecha del mes abierto.</p>' : '<p class="small mut">El monto, la fecha y el fondo no se editan: para corregir, se anula (con aprobación de otra persona) y se registra de nuevo.</p>'}`;
};

MODALS['conteo-nuevo'] = (_, m) => {
  m.form = true; const hubo = m.hubo !== false, dest = m.destino || 'general';
  return `<h2>Contar ofrenda</h2><p class="small mut">Primer contador: ${esc(me().nombre)}. El segundo contador anota su propio conteo desde su usuario y debe coincidir.</p>
  <form data-f="conteo"><div class="f2"><div><label>Fecha del culto</label><input type="date" name="fecha" value="${hoy()}" max="${hoy()}" required></div><div><label>Reunión</label>${sel('reunion', REUNIONES, REUNIONES[0])}</div></div>
  <label class="chk"><input type="checkbox" name="hubo" ${hubo ? 'checked' : ''} data-dyn="hubo"> Hubo ofrenda</label>
  ${hubo ? `<div class="f2"><div><label>Efectivo contado</label><input name="efectivo" inputmode="numeric" placeholder="0"></div><div><label>Transferencias recibidas</label><input name="transferencias" inputmode="numeric" placeholder="0"></div>
  <div><label>Destino</label><select name="destino" data-dyn="destino">${opts(DESTINOS, dest)}</select></div>${dest !== 'general' ? `<div><label>${dest === 'pastoral' ? 'Pastor' : 'Destinatario'}</label>${sel('destinatario', personasOpts(p => p.tipo === 'persona'), '', 'Elige…', true)}</div>` : ''}</div>` : '<p class="small mut">Se registra igual, para que cada culto tenga su registro.</p>'}
  <label>Observaciones</label><input name="obs" placeholder="Opcional">
  <button style="margin-top:14px;width:100%">Guardar mi conteo</button></form>`;
};
MODALS['conteo'] = id => {
  const c = S.conteos.find(x => x.id === id); if (!c) return null;
  const ciego = c.estado === 'por_confirmar' && c.contador1_id !== me().id, movs = S.movs.filter(m => m.conteo_id === c.id);
  const anP = S.anuls.find(a => a.entidad === 'conteo' && a.registro === c.id && a.estado === 'solicitada');
  return `<h2>${fol('C', c.folio)} · ${esc(c.reunion)} ${fdate(c.fecha)}</h2><div class="row">${est(c.estado)}${c.tardio ? tag('Registro tardío', 't-pe') : ''}${!c.hubo_ofrenda ? tag('Sin ofrenda', 't-gr') : ''}</div>
  <dl class="dl"><dt>Efectivo</dt><dd>${ciego ? '••• (oculto hasta que lo confirme el segundo contador)' : clp(c.efectivo)}</dd><dt>Transferencias</dt><dd>${ciego ? '•••' : clp(c.transferencias)}</dd>${!ciego ? `<dt>Total</dt><dd class="tot">${clp(+c.efectivo + +c.transferencias)}</dd>` : ''}
  <dt>Destino</dt><dd>${esc(DESTINOS[c.destino])}${c.destinatario_id ? ' · ' + esc(pname(c.destinatario_id)) : ''}</dd><dt>Primer contador</dt><dd>${esc(pname(c.contador1_id))} · ${fts(c.contador1_at)}</dd>
  <dt>Segundo contador</dt><dd>${c.contador2_id ? esc(pname(c.contador2_id)) + ' · ' + fts(c.contador2_at) : '—'}</dd><dt>Recibió (tesorero)</dt><dd>${c.recibido_por ? esc(pname(c.recibido_por)) + ' · ' + fts(c.recibido_at) : '—'}</dd>
  <dt>Registrado</dt><dd>${fts(c.registrado_at)}</dd>${c.observaciones ? `<dt>Observaciones</dt><dd>${esc(c.observaciones)}</dd>` : ''}</dl>
  ${c.estado === 'por_confirmar' && has('contador') && c.contador1_id !== me().id ? `<div class="card"><h3 style="margin-top:0">Tu conteo (segundo contador)</h3><form data-f="conteo-ok" data-id="${esc(c.id)}"><div class="f2"><div><label>Efectivo</label><input name="efectivo" inputmode="numeric" placeholder="0"></div><div><label>Transferencias</label><input name="transferencias" inputmode="numeric" placeholder="0"></div></div><button style="margin-top:10px">Confirmar conteo</button></form></div>` : ''}
  ${c.estado === 'confirmado' && has('tesorero') ? `<div class="card"><h3 style="margin-top:0">Recibir el dinero</h3><form data-f="conteo-recibir" data-id="${esc(c.id)}"><div class="f2">${+c.efectivo ? `<div><label>Caja donde queda el efectivo</label>${sel('caja', custOpts(), '', 'Elige…', true)}</div>` : ''}${+c.transferencias ? `<div><label>Cuenta que recibió las transferencias</label>${sel('cuenta', custOpts(['cuenta_personal', 'cuenta_iglesia']), '', 'Elige…', true)}</div>` : ''}${c.destino !== 'general' ? `<div><label>Acuerdo que respalda la entrega</label>${sel('acuerdo', acuOpts(c.fecha), '', 'Elige…', true)}</div>` : ''}</div><button style="margin-top:10px">Confirmo que recibí el dinero</button></form></div>` : ''}
  ${movs.length ? `<h3>Movimientos generados</h3>${movTable(movs)}` : ''}
  <h3>Comprobantes de transferencias</h3>${atts(adjDe('conteo', c.id))}
  <div class="row no-print" style="margin-top:12px">${c.estado !== 'anulado' && has('contador', 'tesorero') ? `<button class="sec" data-a="m" data-id="adjuntar:conteo:${esc(c.id)}">Adjuntar comprobante</button>` : ''}
  ${c.estado === 'recibido' && has('tesorero') && !cerrado(c.fecha) ? `<button class="sec" data-a="m" data-id="gasto-dia:${esc(c.id)}">Registrar gasto pagado ese día</button>` : ''}
  ${c.estado !== 'anulado' && !anP && !cerrado(c.fecha) && has('contador', 'tesorero') ? `<button class="warn" data-a="m" data-id="anular:conteo:${esc(c.id)}">Pedir anulación</button>` : ''}</div>`;
};
MODALS['gasto-dia'] = (id, m) => { const c = S.conteos.find(x => x.id === id); m.form = true; m.conteo = c; return `<h2>Gasto pagado con la ofrenda</h2><p class="small mut">${esc(c.reunion)} ${fdate(c.fecha)}. La ofrenda ya quedó completa como ingreso; el gasto va como egreso aparte, con su comprobante.</p>
  <form data-f="gasto-dia" data-id="${esc(c.id)}"><div class="f2"><div><label>Categoría</label>${sel('categoria', S.cats.filter(x => x.tipo === 'egreso' && x.activo && !x.entrega).map(x => [x.id, x.nombre]), '', 'Elige…', true)}</div><div><label>Monto</label><input name="monto" inputmode="numeric" required></div><div><label>Pagado desde</label>${sel('custodia', custOpts(), '', 'Elige…', true)}</div><div><label>Beneficiario</label>${sel('persona', personasOpts(), '', 'Ninguno')}</div></div>
  <label>Glosa</label><input name="glosa" required minlength="3">${fileIn('boleta')}<button style="margin-top:10px">Registrar egreso</button></form>`; };

// La línea de la cartola desde la que se abre un formulario («recibo-nuevo:linea:…», «mov-nuevo:linea:…»): de ahí salen monto, fecha y cuenta, que no se cambian.
const lineaDe = arg => String(arg || '').startsWith('linea:') ? S.cartola.find(l => l.id === arg.slice(6) && !l.movimiento_id && !l.ignorada) || null : null;
function notaLinea(l) {
  const c = conteoCercano(l);
  return `<div class="note ok"><b>${clp(l.monto)}</b> del ${fdate(l.fecha)}, en ${esc(cname(l.custodia_id))}.<br>${esc(l.descripcion)}${l.documento ? `<br><span class="small">Operación ${esc(l.documento)}</span>` : ''}<br><span class="small">Al guardar, esta línea de la cartola queda unida al registro.</span></div>
  ${c ? `<div class="note">El conteo del ${fdate(c.fecha)} ya anotó ${clp(c.monto)} en transferencias a esta cuenta (${fol('M', c.folio)}). Si esta venía incluida, no la registres otra vez: cierra esta ventana y toca «Ignorar» en la línea.</div>` : ''}
  <input type="hidden" name="custodia" value="${esc(l.custodia_id)}"><input type="hidden" name="fecha" value="${esc(l.fecha)}">`;
}
MODALS['recibo-nuevo'] = (arg, m) => {
  m.form = true; const lin = m.linea = lineaDe(arg), prop = lin ? propuesta(lin, m.persona) : null, puede = p => p.tipo === 'persona' && p.consentimiento;
  if (arg && !lin) return '<h2>Emitir recibo</h2><div class="empty">Esta línea de la cartola ya no está pendiente.</div>';
  const pid = m.persona ?? (prop?.persona && puede(prop.persona) ? prop.persona.id : ''), comps = S.compromisos.filter(c => c.persona_id === pid && c.activo), clase = m.clase || (comps.length ? 'cuota' : 'aporte'), cp = comps.find(c => c.id === m.compromiso) || comps.find(c => c.id === prop?.comp?.id) || comps[0];
  const ultC = localStorage.getItem('tes-ult-custodia') || '', custR = custOpts().some(([id]) => String(id) === ultC) ? ultC : '';
  // El mes de la cuota se elige de una lista: desde que partió el compromiso (o cinco años atrás, lo que sea más reciente) hasta un año adelante, para quien paga por anticipado.
  const mesHoy = hoy().slice(0, 7), tope = sumaMes(mesHoy, -60), ini = cp?.inicio ? cp.inicio.slice(0, 7) : sumaMes(mesHoy, -24);
  const mesesCuota = mesesEntre(ini < tope ? tope : ini > mesHoy ? mesHoy : ini, sumaMes(mesHoy, 12)).reverse();
  const mesDef = lin && cp ? mesPorPagar(cp, S.recibos, lin.fecha, S.cfg.fecha_inicio) : mesHoy;
  return `<h2>Emitir recibo · fondo del templo</h2><form data-f="recibo" data-id="${esc(arg || '')}">${lin ? notaLinea(lin) : ''}
  ${prop?.persona && !puede(prop.persona) && m.persona === undefined ? `<div class="note">${esc(prop.persona.nombre)} todavía no autoriza el uso de sus datos, y sin eso no se le emite un recibo. <button class="lnk" type="button" data-a="m" data-id="persona:${esc(prop.persona.id)}">Abrir su ficha</button></div>` : ''}<label for="rb-q">Buscar persona por nombre</label><input id="rb-q" data-pfil="persona" placeholder="Escribe parte del nombre" autocomplete="off"><label>Persona</label>${sel('persona', personasOpts(p => p.tipo === 'persona' && p.consentimiento), pid, 'Elige…', true).replace('<select', '<select data-dyn="persona"')}
  <p class="small mut">Solo aparecen personas con consentimiento registrado. <button class="lnk" type="button" data-a="m" data-id="persona-nueva">Agregar persona</button></p>
  <div class="f2"><div><label>Concepto</label><select name="clase" data-dyn="clase">${opts({ cuota: 'Cuota del compromiso', aporte: 'Aporte voluntario' }, clase)}</select></div>
  ${clase === 'cuota' ? `<div><label>Compromiso</label>${sel('compromiso', comps.map(c => [c.id, `${clp(c.cuota)} ${PERIODIC[c.periodicidad].toLowerCase()} desde ${fdate(c.inicio)}`]), cp?.id, comps.length ? null : 'Sin compromisos', true)}</div><div><label>Mes de la cuota</label>${sel('periodo', mesesCuota.map(x => [x, fmes(x)]), mesDef, null, true)}</div>` : ''}
  ${lin ? `<input type="hidden" name="monto" value="${esc(lin.monto)}"><input type="hidden" name="medio" value="transferencia"></div>` : `<div><label>Monto</label><input name="monto" inputmode="numeric" required value="${clase === 'cuota' && cp ? cp.cuota : ''}"></div><div><label>Medio de pago</label><select name="medio" data-dyn="medio">${opts(MEDIOS, m.medio || 'efectivo')}</select></div>
  <div><label>Dónde queda el dinero</label>${sel('custodia', custOpts(), custR, 'Elige…', true)}</div><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}" max="${hoy()}"></div></div>`}
  ${lin && cp && clase === 'cuota' && +lin.monto >= 2 * cp.cuota ? `<p class="ayuda">Alcanza para ${Math.floor(lin.monto / cp.cuota)} cuotas de ${clp(cp.cuota)}. El recibo lleva un solo mes: el primero que cubre.</p>` : ''}
  ${!lin && (m.medio || 'efectivo') !== 'efectivo' ? fileIn('comprobante_transferencia', false) : ''}
  <button style="margin-top:14px;width:100%">Emitir recibo</button></form>`;
};
MODALS['recibo'] = (id, m) => {
  const r = S.recibos.find(x => x.id === id) || m.temp; if (!r) return null;
  const p = S.personas.find(x => x.id === r.persona_id), url = verUrl(r.codigo), anP = S.anuls.find(a => a.entidad === 'recibo' && a.registro === r.id && a.estado === 'solicitada');
  const texto = `${S.cfg.iglesia}: recibo ${fol('R', r.folio)} por ${clp(r.monto)} (${r.clase === 'cuota' ? 'cuota ' + fmes(r.periodo_cuota) : 'aporte'}) del ${fdate(r.fecha)}. Verifícalo en ${url}`;
  const tel = (p?.telefono || '').replace(/\D/g, ''), wa = tel ? `https://wa.me/${tel.length === 9 ? '56' + tel : tel}?text=${encodeURIComponent(texto)}` : `https://wa.me/?text=${encodeURIComponent(texto)}`;
  return `<div class="recibo"><img class="only-print" src="marca/logo-horizontal-negro.png" alt="" width="180" height="58"><div class="row sp"><h2 style="margin:0">Recibo ${fol('R', r.folio)}</h2>${est(r.estado || 'vigente')}</div><p class="mut">${esc(S.cfg.iglesia)}${S.cfg.rut ? ' · RUT ' + esc(S.cfg.rut) : ''} · Fondo compra del templo</p>
  <dl class="dl"><dt>Recibí de</dt><dd><b>${esc(p?.nombre || '')}</b></dd><dt>Concepto</dt><dd>${r.clase === 'cuota' ? 'Cuota ' + esc(fmes(r.periodo_cuota)) : 'Aporte voluntario'}</dd><dt>Monto</dt><dd class="tot">${clp(r.monto)}</dd><dt>Son</dt><dd>${esc(montoEnPalabras(r.monto))}</dd><dt>Medio</dt><dd>${esc(MEDIOS[r.medio])}</dd><dt>Fecha</dt><dd>${fdate(r.fecha)}</dd>
  <dt>Recibió</dt><dd>${esc(pname(r.receptor_id))}</dd><dt>Registrado</dt><dd>${fts(r.registrado_at)}</dd><dt>Código</dt><dd><code>${esc(r.codigo)}</code></dd><dt>Verificar</dt><dd class="small">${esc(url)}</dd></dl></div>
  ${r.id ? `<h3 class="no-print">Comprobante</h3><div class="no-print">${atts(adjDe('recibo', r.id))}</div>` : ''}
  <div class="row no-print" style="margin-top:12px"><a class="btn" href="${esc(wa)}" target="_blank" rel="noopener" data-enviado="${esc(r.id || '')}">Enviar por WhatsApp</a>${p?.email ? `<a class="btn sec" href="mailto:${esc(p.email)}?subject=${encodeURIComponent('Recibo ' + fol('R', r.folio))}&body=${encodeURIComponent(texto)}" data-enviado="${esc(r.id || '')}">Enviar por correo</a>` : ''}<button class="sec" data-a="imprimir">Imprimir</button>
  ${r.id && r.estado === 'vigente' && has('receptor', 'tesorero') ? `<button class="sec" data-a="m" data-id="adjuntar:recibo:${esc(r.id)}">Adjuntar comprobante</button>${!anP && !cerrado(r.fecha) ? `<button class="warn" data-a="m" data-id="anular:recibo:${esc(r.id)}">Pedir anulación</button>` : ''}` : ''}</div>
  ${r.enviado_at ? `<p class="small mut">Enviado ${fts(r.enviado_at)}</p>` : ''}`;
};
const verUrl = cod => baseEnlaces() + '#v=' + cod;

MODALS['anular'] = (arg, m) => { const [ent, id] = arg.split(':'); m.form = true; return `<h2>Pedir anulación</h2><p>La anulación la aprueba otra persona (un aprobador). El registro queda visible, marcado como anulado.</p><form data-f="anular" data-id="${esc(arg)}"><label>Motivo</label><textarea name="motivo" required minlength="5"></textarea><button class="warn" style="margin-top:10px">Enviar solicitud</button></form>`; };
MODALS['anul-no'] = (id, m) => { m.form = true; return `<h2>Rechazar anulación</h2><form data-f="anul-no" data-id="${esc(id)}"><label>Motivo del rechazo</label><textarea name="nota" required minlength="5"></textarea><button class="guardar">Rechazar anulación</button></form>`; };
MODALS['rechazar'] = (id, m) => { m.form = true; return `<h2>Rechazar movimiento</h2><form data-f="rechazar" data-id="${esc(id)}"><label>Motivo</label><textarea name="nota" required minlength="5"></textarea><button class="guardar">Rechazar movimiento</button></form>`; };
MODALS['justificar'] = (id, m) => { m.form = true; return `<h2>Justificar pendiente</h2><p class="small mut">La justificación queda en el cierre del mes, a la vista de la comisión revisora.</p><form data-f="justificar" data-id="${esc(id)}"><label>Justificación</label><textarea name="t" required minlength="10"></textarea><button class="guardar">Guardar justificación</button></form>`; };
MODALS['asignar-acuerdo'] = (id, m) => { const mv = S.movs.find(x => x.id === id); m.form = true; return `<h2>Asignar acuerdo</h2><form data-f="asignar-acuerdo" data-id="${esc(id)}"><label>Acuerdo vigente</label>${sel('acuerdo', acuOpts(mv.fecha), '', 'Elige…', true)}<button class="guardar">Asignar acuerdo</button></form>`; };
MODALS['adjuntar'] = (arg, m) => { const [ent, id] = arg.split(':'); m.form = true; return `<h2>Adjuntar</h2><p class="small mut">Los adjuntos no se reemplazan: si hay un error, se agrega otro. Se guarda la huella digital del archivo y la hora de carga.</p><form data-f="adjuntar" data-id="${esc(arg)}">${fileIn(ent === 'acuerdo' ? 'acta' : ent === 'obligacion' ? 'certificado' : ent === 'conteo' || ent === 'recibo' ? 'comprobante_transferencia' : 'boleta')}<button class="guardar">Subir archivo</button></form>`; };
MODALS['entrega-foto'] = (id, m) => { m.form = true; return `<h2>Foto del recibo firmado</h2><form data-f="entrega-foto" data-id="${esc(id)}">${fileIn('recibo_firmado', false)}<label>Nota (por ejemplo, si lo llevó otra persona)</label><input name="nota"><button style="margin-top:10px">Confirmar entrega</button></form>`; };
MODALS['firma'] = (id, m) => { m.form = true; const mv = S.movs.find(x => x.id === id); return `<h2>Firma de quien recibe</h2><p>${esc(mv.persona)} recibe ${clp(mv.monto)}: ${esc(mv.glosa)}</p><canvas id="firma" width="640" height="240" class="firma"></canvas><div class="row" style="margin-top:8px"><button class="sec" type="button" data-a="firma-borrar">Borrar</button><button type="button" data-a="firma-ok" data-id="${esc(id)}">Confirmar entrega</button></div>`; };

// arg: vacío (meta nueva), «nueva:<id de la deuda>» (nueva, con la deuda ya elegida) o el id de una meta (editar).
MODALS['meta'] = (arg, m) => {
  m.form = true; const nueva = !arg || arg.startsWith('nueva:'), x = nueva ? null : (S.metas || []).find(y => y.id === arg); if (!nueva && !x) return null;
  const obPre = nueva && arg ? arg.slice(6) : '', libres = S.obligs.filter(o => !(S.metas || []).some(y => y.obligacion_id === o.id && y.activa !== false));
  const tipo = x ? x.tipo : m.mtipo || (obPre || libres.length ? 'deuda' : 'recaudacion'), vis = m.mvis || x?.visible || 'tesoreria';
  const recauda = `<div class="f2">${x ? '' : `<div><label for="me-fo">Fondo</label><select id="me-fo" name="fondo" required>${opts(S.fondos.filter(f => f.activo).map(f => [f.id, f.nombre]), '')}</select></div>`}
    <div><label for="me-mo">Cuánto se quiere reunir</label><input id="me-mo" name="monto" inputmode="numeric" required value="${esc(x?.monto_meta ?? '')}"></div>
    <div><label for="me-de">Contar los ingresos desde</label><input id="me-de" type="date" name="desde" required value="${esc(x?.desde || hoy().slice(0, 8) + '01')}"></div></div>
    ${ayuda('Cuenta los ingresos aprobados de ese fondo desde esa fecha. No descuenta los gastos.')}`;
  return `<h2>${x ? 'Editar meta' : 'Crear meta'}</h2><form data-f="meta" data-id="${esc(x?.id || '')}">
  <fieldset class="grupo"><legend>Qué se quiere seguir</legend>
  ${x ? `<p>${x.tipo === 'deuda' ? 'El pago de la deuda' : 'Lo que se reúne en el fondo'} <b>${esc(x.tipo === 'deuda' ? S.obligs.find(o => o.id === x.obligacion_id)?.nombre || '' : fname(x.fondo_id))}</b>.</p><p class="small mut">Esto no se cambia: para seguir otra cosa se crea otra meta.</p>${x.tipo === 'recaudacion' ? recauda : ''}`
    : `<div class="seg">${[['deuda', 'El pago de una deuda'], ['recaudacion', 'Lo que se reúne en un fondo']].map(([k, n]) => `<label class="chk"><input type="radio" name="mtipo" value="${k}" ${k === tipo ? 'checked' : ''} data-dyn="mtipo"> ${n}</label>`).join('')}</div>
    ${tipo === 'recaudacion' ? recauda : libres.length ? `<label for="me-ob">Deuda</label><select id="me-ob" name="obligacion" required>${opts(libres.map(o => [o.id, `${o.nombre} (${clp(o.monto)})`]), obPre, libres.length > 1 ? 'Elige…' : null)}</select>${ayuda('El avance es el capital ya pagado: cada cuota pagada completa y cada abono aprobado.')}`
      : `<p class="note">${S.obligs.length ? 'Todas las deudas registradas ya tienen una meta activa.' : 'Aún no hay deudas registradas. Agrégala primero en Deudas.'}</p>`}`}
  <label for="me-n">Nombre de la meta</label><input id="me-n" name="nombre" required minlength="3" maxlength="120" value="${esc(x?.nombre || '')}" placeholder="Pagar la hipoteca del templo">${ayuda('Es lo que verán todos. No pongas nombres de personas.')}
  <label for="me-ha">Fecha para cumplirla <span class="opc">opcional</span></label><input id="me-ha" type="date" name="hasta" value="${esc(x?.hasta || '')}"></fieldset>
  <fieldset class="grupo"><legend>Quién puede verla</legend>
  <div class="opciones">${[['tesoreria', 'Solo tesorería', 'El equipo de tesorería, el directorio y la comisión revisora.'], ['miembros', 'También los miembros', 'Quienes entran con su usuario a ver sus aportes.'], ['publico', 'Cualquiera con el enlace', 'Sin usuario ni contraseña. Sirve para proyectarla en una reunión o compartirla.']]
    .map(([k, n, d]) => `<label class="opcion"><input type="radio" name="visible" value="${k}" ${vis === k ? 'checked' : ''} data-dyn="mvis"><span><b>${n}</b><small>${d}</small></span></label>`).join('')}</div>
  ${vis !== 'tesoreria' ? `<label for="me-mos">Qué ven quienes no son de tesorería</label><select id="me-mos" name="mostrar">${opts({ ambos: 'Porcentaje y montos', porcentaje: 'Solo el porcentaje, sin montos', monto: 'Montos, con el porcentaje al lado' }, x?.mostrar || 'ambos')}</select>${ayuda('En ningún caso se muestra al acreedor ni datos de personas.')}` : `<input type="hidden" name="mostrar" value="${esc(x?.mostrar || 'ambos')}">`}</fieldset>
  <details class="grupo" data-k="mmas"${(m.mmas ?? !!x?.notas) ? ' open' : ''}><summary>Nota interna <span class="opc">opcional</span></summary><label for="me-no">Nota</label><textarea id="me-no" name="notas" maxlength="500">${esc(x?.notas || '')}</textarea>${ayuda('Solo la ve tesorería.')}</details>
  ${x ? `<label class="chk"><input type="checkbox" name="activa" ${x.activa !== false ? 'checked' : ''}> Meta activa</label>${ayuda('Al desmarcarla queda archivada: deja de mostrarse, pero no se borra.')}` : ''}
  <button class="guardar">${x ? 'Guardar meta' : 'Crear meta'}</button></form>`;
};

MODALS['persona-nueva'] = (_, m) => personaForm(null, m);
MODALS['persona'] = (id, m) => {
  const p = S.personas.find(x => x.id === id); if (!p) return null;
  if (m.editar) return personaForm(p, m);
  const comps = S.compromisos.filter(c => c.persona_id === p.id);
  return `<h2>${esc(p.nombre)}</h2><div class="row">${p.directorio ? tag('Integra el directorio', 't-pe') : ''}${p.familiar_directorio ? tag('Familiar de directorio', 't-pe') : ''}${p.anonimizado ? tag('Datos retirados', 't-gr') : ''}</div>
  <dl class="dl"><dt>Tipo</dt><dd>${p.tipo === 'entidad' ? 'Empresa o entidad' : 'Persona'}</dd>${p.nombres ? `<dt>Nombres</dt><dd>${esc(p.nombres)}</dd><dt>Apellidos</dt><dd>${esc([p.apellido_paterno, p.apellido_materno].filter(Boolean).join(' '))}</dd>` : ''}<dt>Correo</dt><dd>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : '<span class="mut">Sin correo</span>'}</dd><dt>Teléfono</dt><dd>${p.telefono ? `<a class="d" href="tel:${esc(p.telefono)}">${esc(telefonoMostrar(p.telefono))}</a>` : '<span class="mut">Sin teléfono</span>'}</dd>${p.rut ? `<dt>RUT</dt><dd>${esc(rutMostrar(p.rut))}</dd>` : ''}${p.cargo ? `<dt>${p.tipo === 'entidad' ? 'Rubro' : 'Cargo'}</dt><dd>${esc(p.cargo)}</dd>` : ''}
  ${p.familia_id ? `<dt>Misma familia que</dt><dd>${esc(pname(p.familia_id))}</dd>` : ''}${S.personas.filter(x => x.familia_id === p.id).length ? `<dt>Familiares</dt><dd>${S.personas.filter(x => x.familia_id === p.id).map(x => esc(x.nombre)).join(', ')}</dd>` : ''}
  ${respuestaAviso(p)}<dt>Consentimiento</dt><dd>${p.consentimiento ? fdate(p.consentimiento_fecha) + (p.consentimiento_medio ? ' · ' + esc(p.consentimiento_medio) : '') : (p.tipo === 'entidad' ? 'No aplica' : p.email ? 'Pendiente: lo acepta al entrar por primera vez' : 'Pendiente: márcalo en la ficha cuando la persona lo autorice')}</dd>
  <dt>Roles</dt><dd>${esc(p.roles.map(r => ROLES[r]).join(', ') || 'Sin acceso')}${p.tope_aprobacion != null ? ' · tope ' + clp(p.tope_aprobacion) : ''}</dd><dt>Usuario</dt><dd>${p.user_id ? 'Vinculado' : p.invitado_at ? `Invitación enviada el ${esc(fts(p.invitado_at))}. Todavía no entra.` : 'Sin usuario'}</dd></dl>
  ${veAportes() && p.tipo === 'persona' ? `<h3>Compromisos con el fondo del templo</h3>${tbl(['$Cuota', 'Periodicidad', 'Desde', 'Hasta', ''], comps.map(c => ({ cells: [clp(c.cuota), PERIODIC[c.periodicidad], fdate(c.inicio), c.fin ? fdate(c.fin) : '', c.activo && has('tesorero', 'receptor') ? `<button class="lnk" data-a="comp-fin" data-id="${esc(c.id)}">Terminar</button>` : tag('Terminado', 't-gr')] })), 'Sin compromisos.')}
   <div class="row" style="margin-top:8px">${has('tesorero', 'receptor') && p.consentimiento ? `<button class="sec" data-a="m" data-id="compromiso:${esc(p.id)}">Agregar compromiso</button>` : ''}<button class="sec" data-a="estado-cuenta" data-id="${esc(p.id)}">Estado de cuenta</button></div><div id="ec"></div>` : ''}
  <div class="row no-print" style="margin-top:16px">${!p.anonimizado && has('admin', 'tesorero', 'receptor', 'secretario') ? `<button class="sec" data-a="persona-editar" data-id="${esc(p.id)}">Editar ficha</button>` : ''}${!p.anonimizado && has('admin') ? `<button class="sec" data-a="m" data-id="roles:${esc(p.id)}">Roles y acceso</button>` : ''}${has('admin') && invitable(p) ? `<button class="sec" data-a="invitar" data-id="${esc(p.id)}">${p.invitado_at ? 'Enviar otra invitación' : 'Enviar invitación'}</button>` : ''}${!p.anonimizado && has('admin', 'tesorero') ? `<button class="warn" data-a="m" data-id="anonimizar:${esc(p.id)}">Retirar datos</button>` : ''}</div>`;
};
function personaForm(p, m) {
  m.form = true; const t = m.tipoP || p?.tipo || 'persona', ent = t === 'entidad';
  // Una ficha anterior trae el nombre en una sola casilla: se propone cómo separarlo y quien edita lo confirma.
  const sep = p?.nombres ? { nombres: p.nombres, paterno: p.apellido_paterno || '', materno: p.apellido_materno || '' } : p && p.tipo === 'persona' ? nombreSeparar(p.nombre) : { nombres: '', paterno: '', materno: '' };
  const propuesta = !ent && !!p && p.tipo === 'persona' && !p.nombres;
  const tel = telefonoSeparar(p?.telefono), pais = paisDe(tel.pais);
  const mas = m.mas ?? !!(p && (p.cargo || p.rut || p.directorio || p.familiar_directorio || p.familia_id));
  return `<h2>${p ? 'Editar ficha' : 'Agregar persona'}</h2><form data-f="persona" data-id="${esc(p?.id || '')}">
  <fieldset class="grupo"><legend>Quién es</legend>
  <div class="seg">${Object.entries({ persona: 'Persona', entidad: 'Empresa o entidad' }).map(([k, n]) => `<label class="chk"><input type="radio" name="tipo" value="${k}" ${k === t ? 'checked' : ''} data-dyn="tipoP"> ${n}</label>`).join('')}</div>
  ${ent ? `<label for="pe-n">Nombre o razón social</label><input id="pe-n" name="nombre" required minlength="2" autocomplete="off" value="${esc(p?.nombre || '')}">
  <div class="f2"><div><label for="pe-rut">RUT</label><input id="pe-rut" name="rut" value="${esc(p?.rut || '')}"></div><div><label for="pe-cargo">Rubro o relación con la iglesia</label><input id="pe-cargo" name="cargo" value="${esc(p?.cargo || '')}" placeholder="Proveedor, banco, radio…"></div></div>`
  : `<div class="f3"><div><label for="pe-ns">Nombres</label><input id="pe-ns" name="nombres" data-v="nombres" required value="${esc(sep.nombres)}"></div>
  <div><label for="pe-ap">Apellido paterno</label><input id="pe-ap" name="apellido_paterno" data-v="apellido" data-que="el apellido paterno" required value="${esc(sep.paterno)}"></div>
  <div><label for="pe-am">Apellido materno</label><input id="pe-am" name="apellido_materno" data-v="apellido" data-que="el apellido materno" value="${esc(sep.materno)}"></div></div>
  ${propuesta ? `<p class="note">Esta ficha tenía el nombre en una sola casilla: <b>${esc(p.nombre)}</b>. Quedó separado como se ve arriba. Revisa que cada parte esté en su lugar antes de guardar.</p>` : ''}`}</fieldset>
  <fieldset class="grupo"><legend>Contacto</legend>
  <div class="f2"><div><label for="pe-mail">Correo</label><input id="pe-mail" type="email" name="email" autocomplete="off" value="${esc(p?.email || '')}">${ayuda('Hace falta si tendrá usuario para entrar.')}</div>
  <div><label for="pe-tel">Teléfono</label><div class="tel"><select name="pais" id="pe-pais" aria-label="País del teléfono" autocomplete="off">${opts(PAISES.map(x => [x.id, `${x.nombre} (+${x.codigo})`]), tel.pais)}<option value=""${tel.pais ? '' : ' selected'}>Otro país</option></select>
  <input id="pe-tel" name="telefono" value="${esc(pais ? telefonoMostrar(p?.telefono, { nacional: true }) : tel.numero)}"></div><p class="ayuda" id="pe-tel-ay"></p></div></div></fieldset>
  ${ent ? '' : `<details class="grupo" data-k="mas"${mas ? ' open' : ''}><summary>Cargo, RUT, directorio y familia <span class="opc">opcional</span></summary>
  <div class="f2"><div><label for="pe-cargo">Cargo</label><input id="pe-cargo" name="cargo" value="${esc(p?.cargo || '')}" placeholder="Pastor, diácono, tesorero…"></div>
  <div><label for="pe-rut">RUT</label><input id="pe-rut" name="rut" value="${esc(p?.rut || '')}">${ayuda('Solo si un trámite lo exige.')}</div></div>
  <label class="chk"><input type="checkbox" name="directorio" ${p?.directorio ? 'checked' : ''}> Integra el directorio</label>
  <label class="chk"><input type="checkbox" name="familiar" ${p?.familiar_directorio ? 'checked' : ''}> Es familiar directo de alguien del directorio</label>
  ${ayuda('Con cualquiera de las dos marcas, sus pagos piden el acuerdo que los respalda y la aprobación de otra persona.')}
  <label for="pe-fam">Misma familia que</label><select id="pe-fam" name="familia">${opts(personasOpts(x => x.tipo === 'persona' && x.id !== p?.id), p?.familia_id || '', 'Nadie de la lista')}</select></details>
  <fieldset class="grupo consent"><legend>Consentimiento</legend>
  ${p && enApp(p) ? `<p class="small">La persona lo aceptó en la app el ${fdate(p.consentimiento_fecha)}. Solo ella puede retirarlo, desde Mi cuenta.</p><input type="hidden" name="consent" value="on">`
  : `<label class="chk"><input type="checkbox" name="consent" ${p?.consentimiento ? 'checked' : ''}> La persona ya autorizó registrar sus datos y sus aportes</label>
  ${ayuda('Si tendrá usuario, déjalo sin marcar: lo acepta ella misma al entrar por primera vez. Si no tendrá usuario, márcalo cuando te autorice. Mientras esté pendiente, no se le emiten recibos.')}`}
  <div class="f2 det"><div><label for="pe-cf">Fecha en que lo autorizó</label><input id="pe-cf" type="date" name="consent_fecha" max="${hoy()}" value="${esc(p?.consentimiento_fecha || hoy())}"></div>
  <div><label for="pe-cm">Cómo lo autorizó</label><input id="pe-cm" name="consent_medio" value="${esc(p?.consentimiento_medio || '')}" placeholder="Formulario firmado, correo…"></div></div></fieldset>`}
  ${p ? `<label class="chk"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> Ficha activa</label>${ayuda('Una ficha inactiva deja de aparecer al registrar. Su historia se conserva.')}` : ''}
  <button class="guardar">Guardar ficha</button></form>`;
}
MODALS['roles'] = (id, m) => { const p = S.personas.find(x => x.id === id), yo = p.id === me()?.id; m.form = true; return `<h2>Roles de ${esc(p.nombre)}</h2><p class="small mut">${p.email ? `Entra con su correo, ${esc(p.email)}.` : 'Para entrar necesita un correo: escríbelo primero en su ficha.'} Los cambios de permisos quedan en la bitácora.</p>${yo ? '<div class="note">Son tus propios roles: puedes quitarte roles, pero no agregártelos ni subir tu tope. Eso lo hace otro administrador.</div>' : ''}<form data-f="roles" data-id="${esc(id)}"><fieldset class="fs0"><legend>Roles</legend>${Object.entries(ROLES).map(([k, n]) => `<label class="chk"><input type="checkbox" name="r" value="${k}" ${p.roles.includes(k) ? 'checked' : yo ? 'disabled' : ''}> ${n}</label>`).join('')}</fieldset><label for="rt">Tope de aprobación (vacío = sin tope)</label><input id="rt" name="tope" inputmode="numeric" value="${p.tope_aprobacion ?? ''}" ${yo ? 'readonly' : ''}>${invitable({ ...p, roles: ['x'] }) ? `<label class="chk"><input type="checkbox" name="invitar" ${p.invitado_at ? '' : 'checked'}> ${p.invitado_at ? `Enviarle otra invitación (la última fue el ${esc(fts(p.invitado_at))})` : 'Enviarle un correo para que cree su contraseña'}</label>` : ''}<button class="guardar">Guardar roles</button></form>`; };
MODALS['anonimizar'] = (id, m) => { m.form = true; return `<h2>Retirar datos de la persona</h2><p>Se borran su nombre, su contacto y su RUT. Los montos quedan en el libro, sin vínculo con la persona.</p><p class="note"><b>No se puede deshacer.</b></p><form data-f="anonimizar" data-id="${esc(id)}"><label>Motivo y fecha de la solicitud</label><textarea name="motivo" required minlength="5"></textarea><button class="warn" style="margin-top:10px">Retirar datos</button></form>`; };
MODALS['compromiso'] = (pid, m) => { m.form = true; return `<h2>Compromiso con el fondo del templo</h2><p>${esc(pname(pid))}</p><form data-f="compromiso" data-id="${esc(pid)}"><div class="f2"><div><label>Cuota pactada</label><input name="cuota" inputmode="numeric" required></div><div><label>Periodicidad</label>${sel('periodicidad', PERIODIC, 'mensual')}</div><div><label>Desde</label><input type="date" name="inicio" value="${hoy().slice(0, 8)}01" required></div><div><label>Hasta (opcional)</label><input type="date" name="fin"></div></div><button class="guardar">Guardar compromiso</button></form>`; };

MODALS['acuerdo-nuevo'] = (_, m) => { m.form = true; return `<h2>Registrar acuerdo</h2><form data-f="acuerdo"><div class="f2"><div><label>Fecha</label><input type="date" name="fecha" required max="${hoy()}"></div><div><label>Órgano</label>${sel('organo', { directorio: 'Directorio', asamblea: 'Asamblea' }, 'directorio')}</div><div><label>Acta o número</label><input name="numero"></div><div><label>Vigente hasta (opcional)</label><input type="date" name="hasta"></div></div><label>Materia</label><textarea name="materia" required minlength="5" placeholder="Por ejemplo: la ofrenda del primer domingo de cada mes se entrega al pastor."></textarea>${fileIn('acta', false)}<button class="guardar">Registrar acuerdo</button></form>`; };
MODALS['oblig-nueva'] = (_, m) => { m.form = true; return `<h2>Agregar deuda</h2><form data-f="oblig">
  <fieldset class="grupo"><legend>La deuda</legend>
  <div class="f2"><div><label>Nombre</label><input name="nombre" required minlength="3" placeholder="Hipoteca del templo">${ayuda('Es el nombre que verán todos. No pongas nombres de personas.')}</div><div><label>Tipo</label>${sel('tipo', TIPO_OBLIG, 'hipoteca')}</div>
  <div><label>Monto que se debe</label><input name="monto" inputmode="numeric" required>${ayuda('Solo el capital, sin los intereses.')}</div><div><label>Fondo que la paga</label>${sel('fondo', S.fondos.map(f => [f.id, f.nombre]), S.fondos.find(f => f.clave === 'templo')?.id)}</div></div></fieldset>
  <fieldset class="grupo"><legend>A quién se le debe</legend>
  <div class="f2"><div><label>Acreedor</label><input name="acreedor" required placeholder="Banco, persona o institución"></div><div><label>Si es alguien de la lista de personas</label>${sel('persona', personasOpts(), '', 'No está en la lista')}${ayuda('Para un préstamo de un hermano o de un integrante del directorio.')}</div>
  <div><label>Documento que la respalda</label><input name="documento" placeholder="Escritura, pagaré, acuerdo…"></div></div></fieldset>
  <fieldset class="grupo"><legend>Acuerdo de la asamblea</legend>
  <label>Acuerdo que la autorizó</label>${sel('acuerdo', acuAsamblea(), '', 'Todavía no está registrado')}${ayuda('El estatuto (art. 22) pide que la asamblea apruebe un préstamo o una hipoteca. Si el acuerdo no está en Acuerdos, puedes enlazarlo después: mientras tanto la deuda queda en los pendientes del mes.')}</fieldset>
  <fieldset class="grupo"><legend>Pagos</legend>
  <div class="f2"><div><label>Desde</label><input type="date" name="inicio" required></div><div><label>Día de pago de cada mes</label><input name="dia" type="number" min="1" max="28" step="1" inputmode="numeric" value="5">${ayuda('Entre 1 y 28. Déjalo vacío si no tiene día fijo.')}</div></div></fieldset>
  <button class="guardar">Guardar deuda</button></form>`; };
MODALS['bien'] = id => { const b = (S.bienes || []).find(x => x.id === id); if (!b) return '<h2>Bien</h2><p>No se encontró.</p>';
  const pago = b.movimiento_id && S.movs.find(m => m.id === b.movimiento_id);
  return `<h2>${esc(folB(b))} · ${esc(b.nombre)}</h2><dl class="dl">
    <dt>Categoría</dt><dd>${esc(BIEN_CAT[b.categoria] || b.categoria)}</dd><dt>Cantidad</dt><dd>${fnum(b.cantidad)}</dd>
    <dt>Dónde está</dt><dd>${esc(b.ubicacion || 'Sin indicar')}</dd><dt>Responsable</dt><dd>${esc(b.responsable_id ? pname(b.responsable_id) : 'Sin indicar')}</dd>
    <dt>Estado</dt><dd>${enUso(b) ? tag(...BIEN_EST[b.estado]) : tag('Dado de baja', 't-gr')}</dd>
    <dt>Llegó</dt><dd>${b.fecha_adquisicion ? fdate(b.fecha_adquisicion) : 'Sin fecha'} · ${esc(BIEN_ORIGEN[b.origen] || b.origen)}</dd>
    <dt>Valor</dt><dd>${b.valor == null ? 'Sin anotar' : clp(b.valor)}</dd>
    ${pago ? `<dt>Pagado con</dt><dd><button class="lnk" data-a="m" data-id="mov:${esc(pago.id)}">${fol('M', pago.folio)}</button> · ${esc(pago.glosa)}</dd>` : ''}
    ${b.notas ? `<dt>Notas</dt><dd>${esc(b.notas)}</dd>` : ''}
    ${b.baja_fecha ? `<dt>Baja</dt><dd>${fdate(b.baja_fecha)}: ${esc(b.baja_motivo)} (${esc(pname(b.baja_por))})</dd>` : ''}</dl>
  ${enUso(b) && has('tesorero') ? `<div class="row acc"><button data-a="m" data-id="bien-editar:${esc(b.id)}">Editar</button><button class="sec" data-a="m" data-id="bien-baja:${esc(b.id)}">Dar de baja</button></div>` : ''}`; };
function formBien(b) {
  const v = b || { categoria: 'otro', cantidad: 1, origen: 'compra', estado: 'bueno' };
  return `<form data-f="bien"${b ? ` data-id="${esc(b.id)}"` : ''}>
  <fieldset class="grupo"><legend>Qué es</legend>
  <div class="f2"><div><label>Nombre</label><input name="nombre" required minlength="3" value="${esc(v.nombre || '')}" placeholder="Mesa de sonido de 16 canales">${ayuda('Dilo como lo reconocería cualquiera, con marca o modelo si sirve.')}</div>
   <div><label>Categoría</label>${sel('categoria', Object.entries(BIEN_CAT), v.categoria)}</div></div>
  <div class="f2"><div><label>Cantidad</label><input name="cantidad" type="number" inputmode="numeric" min="1" max="100000" required value="${esc(v.cantidad)}">${ayuda('Por ejemplo, 40 sillas iguales van en una sola línea.')}</div>
   <div><label>Estado</label>${sel('estado', Object.entries(BIEN_EST).map(([k, [t]]) => [k, t]), v.estado)}</div></div></fieldset>
  <fieldset class="grupo"><legend>Dónde está</legend>
  <div class="f2"><div><label>Lugar</label><input name="ubicacion" value="${esc(v.ubicacion || '')}" placeholder="Templo, bodega, salón…"></div>
   <div><label>Responsable</label>${sel('responsable', personasOpts(), v.responsable_id || '', 'Nadie en particular')}${ayuda('Quien lo tiene o lo cuida, si es alguien en particular.')}</div></div></fieldset>
  <fieldset class="grupo"><legend>Cómo llegó</legend>
  <div class="f2"><div><label>Origen</label>${sel('origen', Object.entries(BIEN_ORIGEN), v.origen)}</div>
   <div><label>Fecha de llegada</label><input name="fecha" type="date" max="${hoy()}" value="${esc(v.fecha_adquisicion || '')}">${ayuda('Si se enlaza al pago y la dejas vacía, se usa la fecha del pago.')}</div></div>
  <div class="f2"><div><label>Valor (pesos)</label><input name="valor" inputmode="numeric" value="${v.valor == null ? '' : esc(v.valor)}" placeholder="Opcional">${ayuda('Lo que costó o lo que vale hoy, por el total de la cantidad. Si no se sabe, déjalo vacío.')}</div>
   <div><label>Pagado con</label>${sel('movimiento', pagosOpts(v.movimiento_id), v.movimiento_id || '', 'No está en el libro')}${ayuda('El gasto del libro con que se compró. Solo para bienes comprados.')}</div></div></fieldset>
  <details class="mas"${v.notas ? ' open' : ''}><summary>Notas (opcional)</summary><textarea name="notas" rows="2" placeholder="Número de serie, garantía, quién lo donó…">${esc(v.notas || '')}</textarea></details>
  <button class="guardar">${b ? 'Guardar cambios' : 'Agregar al inventario'}</button></form>`;
}
MODALS['bien-nuevo'] = (_, m) => { m.form = true; return `<h2>Agregar bien</h2>${formBien(null)}`; };
MODALS['bien-editar'] = (id, m) => { m.form = true; const b = (S.bienes || []).find(x => x.id === id); return `<h2>Editar ${esc(b ? folB(b) : 'bien')}</h2>${formBien(b)}`; };
MODALS['bien-baja'] = (id, m) => { m.form = true; const b = (S.bienes || []).find(x => x.id === id);
  return `<h2>Dar de baja</h2><p>${esc(b ? folB(b) + ' · ' + b.nombre : '')}</p><p class="small mut">El bien sale del inventario en uso y queda en la lista de bajas con su fecha y su motivo. No se deshace.</p>
  <form data-f="bien-baja" data-id="${esc(id)}"><label>Fecha</label><input name="fecha" type="date" required max="${hoy()}" value="${hoy()}">
  <label>Motivo</label><textarea name="motivo" required minlength="5" rows="2" placeholder="Se vendió, se perdió, se rompió y no tiene arreglo…"></textarea>
  <button class="guardar">Dar de baja</button></form>`; };
MODALS['oblig-acuerdo'] = (id, m) => { const o = S.obligs.find(x => x.id === id); m.form = true; const l = acuAsamblea();
  return `<h2>Enlazar acuerdo de asamblea</h2><p class="small mut">${esc(o?.nombre || '')}. Una vez enlazado, el acuerdo no se cambia.</p>${l.length
    ? `<form data-f="oblig-acuerdo" data-id="${esc(id)}"><label>Acuerdo de la asamblea</label>${sel('acuerdo', l, '', 'Elige…', true)}<button class="guardar">Enlazar acuerdo</button></form>`
    : `<div class="empty"><p>Aún no hay acuerdos de la asamblea registrados.</p><p class="small">Regístralo primero en <a href="#acuerdos">Acuerdos</a> y vuelve aquí.</p></div>`}`; };
MODALS['cuotas'] = (id, m) => { m.form = true; return `<h2>Calendario de cuotas</h2>${intro('Pega la tabla del banco o genera cuotas iguales. Las cuotas cargadas no se editan después.')}<form data-f="cuotas" data-id="${esc(id)}"><fieldset class="grupo"><legend>Pegar la tabla</legend><label>Una cuota por línea</label><textarea name="tabla" placeholder="1;05-01-2027;350000;210000"></textarea>${ayuda('Cada línea lleva: número; vencimiento (DD-MM-AAAA); monto; capital. Separados con punto y coma.')}</fieldset><fieldset class="grupo"><legend>O generar cuotas iguales</legend><div class="f2"><div><label>Cantidad</label><input name="n" inputmode="numeric"></div><div><label>Primer vencimiento</label><input type="date" name="primero"></div><div><label>Monto de cada cuota</label><input name="monto" inputmode="numeric"></div><div><label>Capital de cada cuota</label><input name="capital" inputmode="numeric" placeholder="Igual al monto"></div></div>${ayuda('El capital es la parte de la cuota que baja la deuda. Si no hay intereses, es igual al monto.')}</fieldset><button class="guardar">Cargar cuotas</button></form>`; };
MODALS['arqueo-nuevo'] = (_, m) => { m.form = true; const c = m.cust; return `<h2>Registrar arqueo</h2><p class="small mut">Cuenta el efectivo (o anota el saldo de la cuenta) junto a otra persona. Ella confirma desde su usuario.</p><form data-f="arqueo"><div class="f2"><div><label>Custodia</label><select name="custodia" data-dyn="cust" required>${opts(custOpts(), c, 'Elige…')}</select></div><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}" max="${hoy()}"></div><div><label>Monto contado</label><input name="contado" inputmode="numeric" required></div></div>${c ? `<p>Saldo calculado al día de hoy: <b>${sclp(saldo(a => a.cust === +c, hoy()))}</b></p>` : ''}<label>Nota</label><input name="nota"><button class="guardar">Registrar arqueo</button></form>`; };
MODALS['suma'] = arg => {
  const [f, c] = arg.split(':'), fid = f ? +f : null, cid = c ? +c : null, h = S.saldoF;
  const l = asientos().filter(a => (fid == null || a.fondo === fid) && (cid == null || a.cust === cid) && a.m.fecha <= h).sort((a, b) => a.m.fecha.localeCompare(b.m.fecha) || a.m.folio - b.m.folio);
  let acc = 0; const rows = l.map(a => { acc += a.imp; return { t: [fol('M', a.m.folio), a.m.categoria || TIPOS[a.m.tipo], a.m.glosa, fdate(a.m.fecha)].join(' '), attrs: `class="clk" data-a="m" data-id="mov:${esc(a.m.id)}"`, cells: [fol('M', a.m.folio), fdate(a.m.fecha), esc(a.m.categoria || TIPOS[a.m.tipo]) + `<div class="small mut">${esc(a.m.glosa)}</div>`, a.m.con_respaldo || !['ingreso', 'egreso'].includes(a.m.tipo) ? '' : tag('Sin comprobante', 't-pe'), sclp(a.imp), sclp(acc)] }; });
  return `<h2>${fid ? esc(fname(fid)) : 'Todos los fondos'} · ${cid ? esc(cname(cid)) : 'todas las custodias'}</h2><p class="mut">Saldo al ${fdate(h)}: <b>${sclp(acc)}</b> = suma de ${l.length} movimientos. Toca uno para ver su comprobante.</p>${lista('suma-' + (fid ?? 'todos') + '-' + (cid ?? 'todas'), rows, { que: 'movimientos de esta suma', buscar: 'Folio o concepto', texto: r => r.t, abrirEn: fs => fs.length - 1, pinta: fs => tbl(['Folio', 'Fecha', 'Concepto', '', '$Importe', '$Acumulado'], fs) })}`;
};
MODALS['obs-nueva'] = (arg, m) => { const [ent, ref] = (arg || '').split(':'); m.form = true; return `<h2>Nueva observación</h2><form data-f="obs"><div class="f2"><div><label>Sobre</label>${sel('entidad', { movimiento: 'Un movimiento', periodo: 'Un mes', fondo: 'Un fondo', recibo: 'Un recibo', conteo: 'Un conteo', general: 'General' }, ent || 'movimiento')}</div><div><label>Referencia</label><input name="ref" value="${esc(ref || '')}" placeholder="M-00012, 2026-11, General…"></div><div><label>Prioridad</label>${sel('prioridad', { alta: 'Alta', media: 'Media', baja: 'Baja' }, 'media')}</div><div><label>Responsable</label>${sel('responsable', personasOpts(p => p.roles.length), '', 'Sin asignar')}</div><div><label>Fecha límite</label><input type="date" name="limite"></div></div><label>Observación</label><textarea name="texto" required minlength="5"></textarea><button class="guardar">Guardar observación</button></form>`; };
MODALS['obs'] = (id, m) => { const o = S.obs.find(x => x.id === id); if (!o) return null; m.form = true; const rs = S.resp.filter(r => r.observacion_id === id);
  return `<h2>Observación</h2><div class="row">${est(o.estado)}${tag('Prioridad ' + o.prioridad)}</div><dl class="dl"><dt>Sobre</dt><dd>${esc(o.entidad)} ${esc(o.referencia || '')}</dd><dt>Escribió</dt><dd>${esc(pname(o.created_by))} · ${fts(o.created_at)}</dd>${o.responsable_id ? `<dt>Responsable</dt><dd>${esc(pname(o.responsable_id))}</dd>` : ''}${o.fecha_limite ? `<dt>Fecha límite</dt><dd>${fdate(o.fecha_limite)}</dd>` : ''}</dl><p>${esc(o.texto)}</p>
  <h3>Historial</h3>${rs.length ? rs.map(r => `<div class="card" style="margin-bottom:8px"><div class="small mut">${esc(pname(r.autor_id))} · ${fts(r.created_at)}${r.estado_nuevo ? ' · cambió a ' + esc(EST[r.estado_nuevo][0]) : ''}</div>${esc(r.texto)}</div>`).join('') : '<p class="mut">Sin respuestas.</p>'}
  ${has('revisor', 'tesorero', 'secretario', 'aprobador', 'receptor') ? `<form data-f="obs-resp" data-id="${esc(id)}"><label>Respuesta</label><textarea name="texto" required></textarea>${has('revisor') ? `<label>Cambiar estado</label>${sel('estado', { pendiente: 'Pendiente', aclarada: 'Aclarada', por_ajustar: 'Por ajustar' }, '', 'Sin cambio')}` : ''}<button style="margin-top:10px">Responder</button></form>` : ''}`; };
MODALS['custodia'] = (id, m) => { const c = S.custodias.find(x => x.id === +id); m.form = true; return `<h2>${c ? 'Editar' : 'Agregar'} custodia</h2><form data-f="custodia" data-id="${esc(id || '')}"><label>Nombre</label><input name="nombre" required value="${esc(c?.nombre || '')}" placeholder="Caja tesorería, Cuenta RUT de…"><label>Tipo</label>${sel('tipo', CUSTODIA_T, c?.tipo || 'caja')}${ayuda('Cuenta de la iglesia: la cuenta a nombre de la iglesia. Todo pago o retiro desde ella lo aprueba el presidente (estatuto, art. 26 b). Cuando ya tiene movimientos, ese tipo no se cambia.')}<label>Responsable</label>${sel('responsable', personasOpts(p => p.tipo === 'persona'), c?.responsable_id || '', 'Ninguno')}<label>Notas</label><input name="notas" value="${esc(c?.notas || '')}">${c ? `<label class="chk"><input type="checkbox" name="activo" ${c.activo ? 'checked' : ''}> Activa</label>` : ''}<button class="guardar">Guardar custodia</button></form>`; };
MODALS['fondo'] = (id, m) => { const f = S.fondos.find(x => x.id === +id); m.form = true; return `<h2>${f ? 'Editar' : 'Agregar'} fondo</h2><form data-f="fondo" data-id="${esc(id || '')}"><label>Nombre</label><input name="nombre" required value="${esc(f?.nombre || '')}"><label class="chk"><input type="checkbox" name="sec" ${f?.permite_secretario ? 'checked' : ''}> El secretario registra este fondo</label>${f ? `<label class="chk"><input type="checkbox" name="activo" ${f.activo ? 'checked' : ''}> Activo</label>` : ''}<button class="guardar">Guardar fondo</button></form>`; };
MODALS['categoria'] = (id, m) => { const c = S.cats.find(x => x.id === +id); m.form = true; return `<h2>${c ? 'Editar' : 'Agregar'} categoría</h2><form data-f="categoria" data-id="${esc(id || '')}">${c ? '' : `<label>Tipo</label>${sel('tipo', { ingreso: 'Ingreso', egreso: 'Egreso' }, 'egreso')}`}<label>Nombre</label><input name="nombre" required value="${esc(c?.nombre || '')}"><label class="chk"><input type="checkbox" name="entrega" ${c?.entrega ? 'checked' : ''}> Entrega con destinatario (pide acuerdo y confirmación de quien recibe)</label><label class="chk"><input type="checkbox" name="renta" ${c?.posible_renta ? 'checked' : ''}> Posible renta (revisar con el contador)</label>${c ? `<label class="chk"><input type="checkbox" name="activo" ${c.activo ? 'checked' : ''}> Activa</label>` : ''}<button class="guardar">Guardar categoría</button></form>`; };
MODALS['apertura'] = (_, m) => {
  m.form = true;
  const hist = S.fondos.map(f => [f, S.movs.filter(x => x.origen === 'importado' && x.fondo_id === f.id && cuenta(x)).map(x => x.fecha).sort()]).filter(([, d]) => d.length);
  const primera = hist.length ? hist.map(([, d]) => d[0]).sort()[0] : null;
  const fecha = primera ? addDays(primera, -1) : S.cfg.fecha_inicio ? addDays(S.cfg.fecha_inicio, -1) : '';
  return `<h2>Saldo de apertura</h2>${intro('Es el saldo con que parte cada fondo, antes de su historia.', ['Si vas a cargar la historia de la auditoría, la fecha va antes de su primera fila.', `Si partes sin historia, es el saldo del arqueo de traspaso al día anterior al inicio (${fdate(S.cfg.fecha_inicio)}).`])}
  ${hist.length ? `<div class="note"><b>Ya hay historia importada.</b><ul class="prosa">${hist.map(([f, d]) => `<li>${esc(f.nombre)}: del ${fdate(d[0])} al ${fdate(d[d.length - 1])}</li>`).join('')}</ul>En esos fondos el saldo de apertura lleva fecha anterior a la historia: con la fecha del corte, el mismo dinero se contaría dos veces. Para repartir el dinero entre caja y cuentas, registra traspasos entre custodias.</div>` : ''}
  <form data-f="apertura"><div class="f2"><div><label for="ap-f">Fondo</label><select id="ap-f" name="fondo">${opts(S.fondos.map(f => [f.id, f.nombre]))}</select></div><div><label for="ap-c">Custodia</label><select id="ap-c" name="custodia" required>${opts(custOpts(), '', 'Elige…')}</select></div><div><label for="ap-m">Monto (negativo si es deuda)</label><input id="ap-m" name="monto" inputmode="numeric" required></div><div><label for="ap-d">Fecha</label><input id="ap-d" type="date" name="fecha" required value="${fecha}"></div></div><button class="guardar">Cargar saldo de apertura</button></form>`;
};
MODALS['historia'] = (_, m) => {
  m.form = true; const r = m.rev;
  const paso1 = `<form data-f="historia"><label for="hi-f">Archivo</label><input id="hi-f" type="file" name="f" accept=".csv,.xlsx,.xls,text/csv" required><button style="margin-top:10px">Revisar archivo</button></form>`;
  if (!r) return `<h2>Importar historia</h2>${intro('Primero se revisa el archivo completo y ves los totales. No se escribe nada hasta que confirmes.', ['Sirve un archivo CSV o Excel.', 'Columnas: fecha, fondo, tipo (ingreso o egreso), categoria, monto, glosa, medio, custodia, folio_original.', 'La historia importada no se edita ni se borra.'])}${paso1}`;
  const err = r.total_errores > 0;
  return `<h2>Importar historia: revisión</h2><p><b>${esc(m.archivo)}</b>: ${r.filas} filas, ${r.nuevas} nuevas${r.repetidas ? `, ${r.repetidas} ya cargadas o repetidas` : ''}.</p>
  ${err ? `<div class="note"><b>${r.total_errores} fila(s) con error.</b> Corrige el archivo y vuelve a revisarlo; no se importa nada mientras haya errores.${tbl(['Fila', 'Error'], r.errores.map(e => ({ cells: [String(e.fila), esc(String(e.mensaje).replace(/^Fila \d+: /, ''))] })))}${r.total_errores > r.errores.length ? `<p class="small">Se muestran los primeros ${r.errores.length}.</p>` : ''}</div>` : ''}
  ${tbl(['Fondo', 'Filas nuevas', 'Desde', 'Hasta', 'Ingresos', 'Egresos', 'Neto'], (r.fondos || []).map(f => ({ cells: [esc(f.fondo), String(f.filas), fdate(f.desde), fdate(f.hasta), clp(f.ingresos), clp(f.egresos), sclp(f.neto)] })), 'No hay filas nuevas.')}
  ${!err && r.nuevas ? `<p class="small mut">Compara estos totales con la planilla antes de importar. Después no se pueden corregir sino con un ajuste.</p><div class="row"><button data-a="historia-importar">Importar ${r.nuevas} movimientos</button><button class="sec" data-a="historia-otro">Elegir otro archivo</button></div>` : `<div class="row"><button class="sec" data-a="historia-otro">Elegir otro archivo</button></div>`}`;
};
/* ----- comprobantes de la carga inicial: una carpeta entera, unida a sus movimientos (web/comprobantes.js) ----- */
const estadoComp = r => !r.folios.length ? 'no' : r.aviso ? 'rev' : 'ok';
const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
MODALS['comprobantes'] = (_, m) => {
  m.form = true;
  if (m.subiendo) {
    const s = m.subiendo, fin = s.fin;
    return `<h2>${fin ? 'Comprobantes subidos' : 'Subiendo comprobantes'}</h2>
    <progress id="cp-pr" max="${s.total}" value="${s.hechos}" aria-labelledby="cp-av"></progress><p id="cp-av" role="status">${avanceComp(s)}</p>
    ${fin && s.fallas.length ? `<div class="note"><b>${s.fallas.length} no se pudieron subir.</b> Puede ser la señal: vuelve a intentarlo.${tbl(['Archivo', 'Movimiento', 'Motivo'], s.fallas.slice(0, 50).map(x => ({ cells: [esc(x.it.fila.nombre), esc(x.it.folio), esc(x.error)] })))}</div>` : ''}
    <div class="row">${fin ? `${s.fallas.length ? `<button data-a="comp-reintentar">Volver a intentar los ${s.fallas.length}</button>` : ''}<button class="${s.fallas.length ? 'sec' : ''}" data-a="close">Listo</button>` : '<button class="sec" data-a="comp-detener">Detener</button>'}</div>
    ${fin ? '' : '<p class="small mut">No cierres esta ventana hasta que termine. Si la cierras, lo que falta no se sube; puedes volver a elegir la carpeta y se salta lo que ya está.</p>'}`;
  }
  if (!m.filas) return `<h2>Comprobantes de la carga inicial</h2>${intro('Une cada archivo de la carpeta de la tesorería anterior con su movimiento de la carga y lo sube como su comprobante.',
    ['Hazlo en un computador: elige la carpeta completa que entregó la tesorería anterior.', 'Primero ves qué archivo va con qué movimiento. No se sube nada hasta que confirmes.', 'Las fotos se achican antes de subir, sin dejar de leerse. Los PDF van tal cual.'])}
    <form data-f="comprobantes"><label for="cp-car">Carpeta de la tesorería anterior</label><input id="cp-car" type="file" name="carpeta" webkitdirectory multiple required><button style="margin-top:10px">Revisar carpeta</button></form>`;
  const f = m.filas, cuenta = k => f.filter(r => estadoComp(r) === k).length, movs = new Set(f.flatMap(r => r.folios)).size, p = m.plan;
  const glosa = fo => { const x = S.movs.find(y => y.id === m.folios.get(fo)?.id); return x ? `${fdate(x.fecha)} · ${x.glosa} · ${clp(x.monto)}` : ''; };
  const ESTADOS = { ok: 'Calza', rev: 'Para revisar', no: 'No calza' }, TAGS = { ok: 't-ok', rev: 't-pe', no: 't-gr' };
  return `<h2>Comprobantes de la carga: revisión</h2><p><b>${esc(m.carpeta || 'Carpeta')}</b>: ${f.length} archivos.</p>
  <ul class="small"><li><b>${cuenta('ok') + cuenta('rev')} calzan</b> con ${movs} movimientos de la carga${cuenta('rev') ? `; ${cuenta('rev')} conviene revisarlos (dice por qué)` : ''}.</li>
  <li>Se suben <b>${p.subir.length}</b>${p.repetidos.length ? `. ${p.repetidos.length} ya estaban adjuntos a su movimiento y se saltan` : ''}. Una foto de talonario con varios recibos se adjunta a cada uno.</li>
  ${cuenta('no') ? `<li><b>${cuenta('no')} no calzan</b> con ningún movimiento y no se suben. Si alguno sirve, adjúntalo a mano desde su movimiento.</li>` : ''}</ul>
  ${lista('comprobantes', f, { que: 'archivos', siempre: true, buscar: 'Archivo o folio', texto: r => [r.ruta, r.folios.join(' '), r.motivo, r.aviso].join(' '),
    filtros: [fSel('estado', 'Estado', ESTADOS, (r, v) => estadoComp(r) === v)],
    pinta: fs => tbl(['Archivo', 'Movimiento de la carga', 'Estado'], fs.map(r => ({ cells: [`<span class="rompe">${esc(r.ruta.split('/').slice(1).join(' / ') || r.nombre)}</span><div class="small mut">${kb(r.bytes)}</div>`,
      r.folios.map(fo => `<b>${esc(fo)}</b><div class="small mut">${esc(glosa(fo))}</div>`).join('') || '—',
      tag(ESTADOS[estadoComp(r)], TAGS[estadoComp(r)]) + (r.motivo || r.aviso ? `<div class="small">${esc(r.motivo || r.aviso)}</div>` : '')] }))) })}
  <div class="row">${p.subir.length ? `<button data-a="comp-subir">${ico('adjuntar')}Subir ${p.subir.length} ${p.subir.length === 1 ? 'archivo' : 'archivos'}</button>` : '<p>No hay nada nuevo para subir.</p>'}<button class="sec" data-a="comp-otra">Elegir otra carpeta</button></div>`;
};
function avanceComp(s) {
  if (s.fin) return `${s.subidos === s.total ? 'Listo: se ' + (s.subidos === 1 ? 'subió 1 comprobante.' : `subieron los ${s.subidos} comprobantes.`) : `Se subieron ${s.subidos} de ${s.total}.`}${s.detenido ? ' Se detuvo antes de terminar.' : ''}`;
  return `Subiendo ${Math.min(s.hechos + 1, s.total)} de ${s.total}…`;
}
function pintarAvanceComp(s) { const pr = $('#cp-pr'), av = $('#cp-av'); if (pr) pr.value = s.hechos; if (av && (s.hechos % 10 === 0 || s.hechos === s.total)) av.textContent = avanceComp(s); }
async function subirComprobantes(lista) {
  const m = S.modal, s = m.subiendo = { total: lista.length, hechos: 0, subidos: 0, fallas: [], fin: false, detenido: false };
  renderModal(true); $('#md [data-a="comp-detener"]')?.focus();
  let i = 0;
  const trabajar = async () => {
    while (i < lista.length && !s.detenido && S.modal === m) {
      const it = lista[i++];
      try { await subirArchivo(it.fila.file, 'movimiento', it.movimiento, { tipo_doc: it.folio.startsWith('TPL-') ? 'recibo' : 'otro' }); s.subidos++; }
      catch (e) { s.fallas.push({ it, error: errMsg(e) }); }
      s.hechos++; pintarAvanceComp(s);
    }
  };
  await Promise.all([trabajar(), trabajar(), trabajar()]);   // tres a la vez: más rápido, sin ahogar una conexión lenta
  if (i < lista.length) s.detenido = true;
  s.fin = true; m.sucio = false; Object.assign(S, await CARGAS.adj());
  if (S.modal === m) { renderModal(true); $('#md [data-a="close"]:not(.x), #md [data-a="comp-reintentar"]')?.focus(); }
}
MODALS['rechazados'] = () => {
  const l = rechazados(); if (!l.length) return null;
  const det = a => [a.p_fecha && fdate(a.p_fecha), a.p_reunion, a.p_persona && pname(a.p_persona), a.p_monto != null && clp(a.p_monto), a.p_efectivo != null && 'efectivo ' + clp(a.p_efectivo), a.p_transferencias ? 'transferencias ' + clp(a.p_transferencias) : ''].filter(Boolean).map(esc).join(' · ');
  return `<h2>Registros rechazados</h2><p class="lead">Se guardaron en este teléfono sin señal y la tesorería no los aceptó al enviarlos: <b>no quedaron registrados</b>.</p><p class="small mut">Corrige la causa y vuelve a intentarlo. O regístralo de nuevo a mano y descártalo aquí.</p>
  ${l.map((x, i) => `<div class="card"><b>${esc(x.etiqueta)}</b><div class="small">${det(x.args)}</div><div class="small mut">Guardado ${fts(x.at)} · rechazado ${fts(x.rechazado_at)}</div><p class="small">Motivo: ${esc(x.error)}</p>
  <div class="row"><button class="sec" data-a="rechazado-reintentar" data-id="${i}">Volver a intentar</button><button class="sec" data-a="rechazado-descartar" data-id="${i}">Ya lo resolví, descartar</button></div></div>`).join('')}`;
};
MODALS['cerrar-historia'] = (_, m) => {
  m.form = true;
  const imp = S.movs.filter(x => (x.origen === 'importado' || x.origen === 'apertura') && cuenta(x)), mias = imp.some(x => x.created_by === me().id);
  const porFondo = S.fondos.map(f => { const l = imp.filter(x => x.fondo_id === f.id); return { f, n: l.length, neto: l.reduce((a, x) => a + sign(x), 0) }; }).filter(x => x.n);
  return `<h2>Cerrar la carga histórica</h2><p>Después de cerrarla no se pueden importar más movimientos ni saldos de apertura, y lo cargado no se edita ni se borra.</p>
  ${tbl(['Fondo', 'Registros', 'Saldo que deja la carga'], porFondo.map(x => ({ cells: [esc(x.f.nombre), String(x.n), sclp(x.neto)] })), 'No hay carga histórica.')}
  ${mias ? '<div class="note">Cargaste parte de esta historia con tu usuario. La debe revisar y cerrar otro aprobador.</div>' : `<form data-f="cerrar-historia"><label for="ch-c">Revisé los saldos contra el registro oficial. Escribe CERRAR para confirmar</label><input id="ch-c" name="c" autocomplete="off" required pattern="[Cc][Ee][Rr][Rr][Aa][Rr]"><button class="warn" style="margin-top:10px">Cerrar carga histórica</button></form>`}`;
};
MODALS['cartola-imp'] = (_, m) => { m.form = true; return `<h2>Importar cartola</h2><form data-f="cartola"><label>Cuenta</label>${sel('custodia', custOpts(['cuenta_iglesia', 'cuenta_personal']), '', 'Elige…', true)}<label>Archivo del banco o de Mercado Pago (CSV o Excel)</label><input type="file" name="f" accept=".csv,.xlsx,.xls,text/csv" required><p class="ayuda">En Mercado Pago: Reportes, «Estado de cuenta», en Excel. Si subes dos veces el mismo período, lo repetido no se duplica.</p><button class="guardar">Importar cartola</button></form>`; };
MODALS['ignorar'] = (id, m) => { m.form = true; return `<h2>Ignorar línea</h2><form data-f="ignorar" data-id="${esc(id)}"><label>Motivo</label><input name="nota" required minlength="5"><button class="guardar">Ignorar línea</button></form>`; };
MODALS['mfa'] = (_, m) => { m.form = true; return `<h2>Activar segundo factor</h2><p>Escanea el código con tu aplicación de autenticación y escribe el código de 6 dígitos que muestra.</p>${m.qr ? `<img src="${esc(m.qr)}" alt="Código QR para la aplicación" style="width:200px;height:200px;background:#fff;border-radius:8px">` : ''}${m.secret ? `<p class="small">Clave manual: <code>${esc(m.secret)}</code></p>` : ''}<form data-f="mfa-enroll"><label>Código</label><input name="c" inputmode="numeric" pattern="\\d{6}" maxlength="6" title="Escribe los 6 dígitos del código." required><button style="margin-top:10px">Verificar y activar</button></form>`; };

// Ayuda de la pantalla en que se está: las tareas que se hacen ahí, paso a paso, y las palabras que aparecen.
// Con «p:tarea» muestra una sola tarea (desde «¿Cómo se hace?»).
MODALS['ayuda'] = id => {
  const pie = `<div class="row" style="margin-top:16px"><button type="button" class="sec" data-a="ir" data-id="guia">Ver toda la guía</button></div>`;
  if (id?.startsWith('p:')) { const x = proceso(id.slice(2)); return x ? `<h2>${esc(x.titulo)}</h2>${procCuerpo(x)}${pie}` : null; }
  const v = GUIA_VISTA[id] ? id : 'inicio', g = GUIA_VISTA[v], nombre = Object.fromEntries(VIEWS())[v] || 'Inicio';
  const todos = g.procesos.map(proceso).filter(Boolean), mios = todos.filter(x => puedeHacer(x, me()?.roles)), l = [...mios, ...todos.filter(x => !mios.includes(x))];
  const rol = ROLES_GUIA[misRolesGuia()[0]];
  return `<h2>Ayuda · ${esc(nombre)}</h2>
  <p class="lead">${esc(VISTA_PARA[v] || '')}</p>
  <div class="row" style="margin-bottom:6px"><button type="button" class="sec" data-a="recorrido" data-id="${esc(v)}">${ico('mostrar')}Mostrarme esta pantalla</button></div>
  ${l.length ? `<h3>Paso a paso</h3>${l.map((x, i) => procHtml(x, i === 0)).join('')}`
    : `<p class="lead">${esc(rol.frase)}</p><h3>Lo que haces en tu rol</h3>${procesosDe(me()?.roles).slice(0, 4).map((x, i) => procHtml(x, i === 0)).join('')}`}
  ${g.palabras.length ? `<h3>Palabras que verás aquí</h3>${palabrasHtml(g.palabras)}` : ''}${pie}`;
};

/* ---------- firma en pantalla ---------- */
function iniciarFirma() {
  const c = $('#firma'); if (!c) return; const x = c.getContext('2d'); x.lineWidth = 3; x.lineCap = 'round'; x.strokeStyle = '#10201c'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); c.dataset.vacia = '1';
  let on = false; const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pos(e)); };
  c.onpointermove = e => { if (!on) return; x.lineTo(...pos(e)); x.stroke(); c.dataset.vacia = ''; };
  c.onpointerup = () => { on = false; };
}

/* ---------- formularios dinámicos ---------- */
function formDinamico() {
  const f = $('#md form'); if (!f || !S.modal) return;
  const p = f.querySelector('[name=persona]'), av = $('#aviso-persona');
  const ob = f.elements.obligacion, nm = f.elements.nombre;
  if (f.dataset.f === 'meta' && ob && nm) { const pon = () => { const o = S.obligs.find(y => y.id === ob.value); if (o && (!nm.value.trim() || nm.value === nm.dataset.auto)) { nm.value = o.nombre; nm.dataset.auto = o.nombre; } }; ob.onchange = pon; pon(); }
  if (p && av) { const upd = () => { const x = S.personas.find(y => y.id === p.value); av.textContent = x && (x.directorio || x.familiar_directorio) ? 'Esta persona integra el directorio o es familiar directo: el pago necesita el acuerdo que lo respalda y la aprobación de otra persona.' : ''; }; p.onchange = upd; upd(); }
}
const NO_RESTAURAR = { persona: ['clase', 'compromiso', 'monto', 'periodo'], clase: ['monto', 'compromiso'], tipo: ['categoria', 'persona'], cust: [] };
function rehacerModal(cambios) {
  const a = document.activeElement, foco = a && $('#md').contains(a) && a.name ? { n: a.name, v: a.value, radio: a.type === 'radio' } : null;
  const marcas = [...$('#md form').querySelectorAll('input[type=checkbox][name]')].map(c => [c.name, c.checked]);
  const vals = Object.fromEntries(new FormData($('#md form'))); Object.keys(cambios).forEach(k => (NO_RESTAURAR[k] || []).forEach(x => delete vals[x])); Object.assign(S.modal, cambios); renderModal(true); const f = $('#md form'); if (!f) return;
  for (const [k, v] of Object.entries(vals)) { const el = f.elements[k]; if (el && v !== '' && el.type !== 'file' && el.type !== 'radio' && el.type !== 'checkbox' && !(k in cambios)) el.value = v; }
  // Las casillas marcadas no se pierden, y el foco vuelve al campo que la persona acaba de cambiar (antes quedaba fuera del diálogo).
  for (const [n, on] of marcas) { const c = f.elements[n]; if (c && c.type === 'checkbox' && !c.dataset.dyn) c.checked = on; }
  if (foco) [...f.querySelectorAll(`[name="${foco.n}"]`)].find(e => !foco.radio || e.value === foco.v)?.focus();
}

/* =========================== acciones =========================== */
const A = {};
A['traslado-ir'] = () => { const n = pendientesAqui(); if (n && !confirm(`¿Ir a la nueva dirección? ${n} registro(s) quedarán solo en este teléfono, en la dirección antigua, y no llegarán a la tesorería.`)) return; trasladoForzado = true; trasladar(); };
async function responderAviso(acepta) {
  const bs = [...document.querySelectorAll('#aviso-bot button')]; bs.forEach(b => (b.disabled = true));
  try {
    await rpc('responder_consentimiento', { p_version: AVISO_DATOS.version, p_sha256: await huellaDelAviso(), p_acepta: acepta });
    S.avisoNo = false; S.consents = await cargarConsents();
    if (acepta) { toast('Gracias. Tu respuesta quedó guardada.'); await refresh(); $('#view h1')?.focus?.(); }
    else { toast('Tu respuesta quedó guardada. Tesorería la verá.'); draw(); }
  } catch (e) { bs.forEach(b => (b.disabled = false)); toast(errMsg(e), true); }
}
A['datos-acepto'] = () => responderAviso(true);
A['datos-no'] = () => { S.avisoNo = true; draw(); $('#aviso-bot [data-a="datos-volver"]')?.focus(); };
A['datos-volver'] = () => { S.avisoNo = false; draw(); $('#aviso-bot [data-a="datos-no"]')?.focus(); };
A['datos-no-si'] = () => responderAviso(false);
A['datos-retirar'] = () => { S.retirando = true; draw(); $('#datos-box [data-a="datos-retirar-no"]')?.focus(); };
A['datos-retirar-no'] = () => { S.retirando = false; draw(); };
A['datos-retirar-si'] = async () => {
  try { await rpc('retirar_consentimiento', {}); S.retirando = false; S.consents = await cargarConsents(); toast('Retiraste tu autorización. Tesorería lo verá.'); draw(); }
  catch (e) { toast(errMsg(e), true); }
};
// comprobantes de la carga inicial (la pantalla está junto a MODALS['comprobantes'])
A['comp-subir'] = () => subirComprobantes(S.modal.plan.subir);
A['comp-reintentar'] = () => subirComprobantes(S.modal.subiendo.fallas.map(x => x.it));
A['comp-detener'] = () => { if (S.modal?.subiendo) { S.modal.subiendo.detenido = true; $('#cp-av').textContent = 'Deteniendo: termina lo que se está subiendo…'; } };
A['comp-otra'] = () => { Object.assign(S.modal, { filas: null, plan: null, subiendo: null }); delete S.pg.comprobantes; renderModal(true); };
A['usar-url'] = () => { const i = $('form[data-f=config] input[name=url]'); if (!i) return; i.value = urlBase(); i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); toast('Dirección puesta. Falta «Guardar configuración».'); };
A.close = pedirCierre;
A['toast-x'] = cerrarToast;
A.seguir = () => marcar();
// (medio segundo de espera: la propuesta aparece al salir del campo y no debe aceptarse con el mismo toque que iba a otro lado)
A['correo-usar'] = (id, b) => { const p = b.closest('.sug-msg'), el = document.getElementById(id); if (!el || Date.now() - +p.dataset.t < 500) return; el.value = b.dataset.correo; p.remove(); el.dispatchEvent(new Event('input', { bubbles: true })); errorDeCampo(el, revisarCampo(el)); el.focus(); };
A.m = arg => { const i = arg.indexOf(':'); const k = i < 0 ? arg : arg.slice(0, i), id = i < 0 ? null : arg.slice(i + 1); openM({ k, id }); };
A.authmode = id => { S.authMode = id; draw(); };
// Guía y ayuda
A.ayuda = () => openM({ k: 'ayuda', id: view() });
A.guia = id => openM({ k: 'ayuda', id: 'p:' + id });
A.ir = id => { closeM(); if (location.hash.slice(1) === id) { draw(); scrollTo(0, 0); } else location.hash = id; };
A['guia-rol'] = id => { S.guiaRol = id; draw(); $(`[data-a="guia-rol"][data-id="${id}"]`)?.focus(); };
A['guia-ok'] = () => { S.guiaOk = firmaGuia(); try { localStorage.setItem(GK, S.guiaOk); } catch { } draw(); $('#view').focus(); };
// Hacer una tarea desde la guía: abre su formulario, o va a su pantalla, con los pasos a la vista.
A.hacer = id => { const p = proceso(id); if (!p?.accion) return; if (p.accion[0] === 'm') openM({ k: p.accion[1], guia: id }); else { S.acomp = id; A.ir(p.accion[1]); } };
A['acomp-fin'] = () => { S.acomp = null; draw(); $('#view').focus(); };
// Recorrido guiado de una pantalla. Si no hay nada que mostrar (o la pantalla no se puede medir), abre la ayuda escrita.
A.recorrido = id => {
  const v = id && veVista(id) ? id : view(), entrada = v === VIEWS()[0][0];
  const partir = () => {
    const n = iniciarRecorrido(paradasDe(v), { fondo: FONDO, alCerrar: () => { if (entrada && !guiaVista()) A['guia-ok'](); else $('#view').focus(); } });
    if (!n) openM({ k: 'ayuda', id: v });
  };
  closeM();
  if (view() !== v || location.hash.slice(1) !== v) { location.hash = v; setTimeout(partir, 120); } else partir();
};
A.recargar = () => refresh();
A['libro-todo'] = () => { const e = S.pg.libro; if (e) { e.f.mes = ''; e.p = 0; } draw(); cajaLista('libro')?.focus({ preventScroll: true }); };
// Cambiar de página en una lista. El identificador trae la lista, hacia dónde (−1 o 1) y desde qué paginador (a: arriba, b: abajo).
A.pag = id => {
  const i = id.lastIndexOf(':'), j = id.lastIndexOf(':', i - 1), k = id.slice(0, j), d = +id.slice(j + 1, i), pos = id.slice(i + 1), e = S.pg[k];
  if (!e) return;
  if (k === 'bitacora') { if (S.logCargando) return; const g = pagina(S.logTotal, porPagina(innerWidth), e.p + d, true); if (g.p === e.p) return; e.p = g.p; S.logFoco = { d, pos }; cargarBitacora(); return; }
  const L = LISTAS[k]; if (!L || !L.g) return;
  const p = Math.min(Math.max(0, e.p + d), L.g.pags - 1); if (p === e.p) return;   // ya estaba en la primera o en la última
  e.p = p; if (repintarLista(k)) trasCambiarPagina(k, d, pos, L.g, L.total, L.que);
};
A['lista-limpiar'] = k => { const e = S.pg[k]; if (!e) return; e.q = ''; for (const c in e.f) e.f[c] = ''; e.p = 0; if (k === 'bitacora') cargarBitacora(); else draw(); (cajaLista(k) || $('#view'))?.focus({ preventScroll: true }); };   // el foco a la lista, no al buscador: en el teléfono abriría el teclado
A['bit-recargar'] = () => { S.logError = null; cargarBitacora(); };
A.sync = () => sincronizar();
A.abrir = async id => { const a = S.adj.find(x => x.id === id); const { data, error } = await sb.storage.from('respaldos').createSignedUrl(a.path, 600); if (error) return toast(errMsg(error), true); open(data.signedUrl, '_blank', 'noopener'); };
A.imprimir = () => print();
A.copiar = async txt => { try { await navigator.clipboard.writeText(txt); toast('Enlace copiado.'); } catch { toast('No se pudo copiar. Mantén presionado el enlace y cópialo a mano.', true, 7000); } };
// Compartir con lo que tenga el teléfono (WhatsApp, correo…). Si el navegador no lo ofrece, se copia el enlace.
A.compartir = async (url, b) => { try { if (!navigator.share) return A.copiar(url); await navigator.share({ title: b?.dataset.t || document.title, url }); } catch (e) { if (e?.name !== 'AbortError') A.copiar(url); } };
A['persona-editar'] = id => openM({ k: 'persona', id, editar: true });
A.aprobar = id => run(() => rpc('aprobar_movimiento', { p_mov: id, p_aprobar: true }), 'Aprobado.').then(ok => ok && closeM());
A['anul-ok'] = id => run(() => rpc('resolver_anulacion', { p_id: id, p_aprobar: true }), 'Anulación aprobada. El registro queda visible como anulado.');
A['arqueo-ok'] = id => run(() => rpc('confirmar_arqueo', { p_id: id }), 'Arqueo confirmado.');
A['entrega-usuario'] = id => run(() => rpc('confirmar_entrega', { p_mov: id, p_via: 'usuario' }), 'Gracias, quedó confirmada la entrega.').then(ok => ok && closeM());
A['entrega-enlace'] = async id => {
  const mv = S.movs.find(x => x.id === id), p = S.personas.find(x => x.id === mv.persona_id);
  const tok = await run(() => rpc('generar_enlace_entrega', { p_mov: id })); if (!tok || tok === true) return;
  const url = baseEnlaces() + '#e=' + tok;
  const txt = `${S.cfg.iglesia}: por favor confirma que recibiste ${clp(mv.monto)} (${mv.glosa}): ${url}`, tel = (p?.telefono || '').replace(/\D/g, '');
  open(tel ? `https://wa.me/${tel.length === 9 ? '56' + tel : tel}?text=${encodeURIComponent(txt)}` : `https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado. Envíalo a quien recibe.'); } catch { }
};
A['firma-borrar'] = () => iniciarFirma();
A['firma-ok'] = async id => {
  const c = $('#firma'); if (c.dataset.vacia) return toast('Falta la firma.', true);
  const b = await new Promise(r => c.toBlob(r, 'image/png')); const f = new File([b], 'firma.png', { type: 'image/png' });
  const ok = await run(async () => { await subirArchivo(f, 'movimiento', id, { tipo_doc: 'firma' }); await rpc('confirmar_entrega', { p_mov: id, p_via: 'firma' }); }, 'Entrega confirmada con firma.'); if (ok) closeM();
};
A['comp-fin'] = id => run(() => rpc('guardar_compromiso', { p_id: id, p_persona: null, p_fondo: null, p_cuota: null, p_periodicidad: null, p_inicio: null, p_fin: hoy(), p_activo: false }), 'Compromiso terminado.');
A['estado-cuenta'] = async id => { try { const ec = await rpc('estado_cuenta', { p_persona: id }); $('#ec').innerHTML = `<h3>Estado de cuenta</h3>${tbl(['$Cuota', 'Desde', '$Esperado', '$Pagado', '$Diferencia'], (ec.compromisos || []).map(c => ({ cells: [clp(c.cuota), fdate(c.inicio), clp(c.esperado), clp(c.pagado), sclp(c.pagado - c.esperado)] })), 'Sin compromisos.')}<p class="small mut">${(ec.recibos || []).length} recibos · total vigente ${clp((ec.recibos || []).filter(r => r.estado === 'vigente').reduce((s, r) => s + +r.monto, 0))}</p>`; } catch (e) { toast(errMsg(e), true); } };
A.pendientes = async () => { try { S.pend[S.cierreP] = await rpc('pendientes', { p_periodo: S.cierreP }); draw(); } catch (e) { toast(errMsg(e), true); } };
A.preparar = async () => { const ok = await run(() => rpc('preparar_cierre', { p_periodo: S.cierreP }), 'Cierre preparado. Ahora lo cierra un aprobador.'); if (!ok) A.pendientes(); else delete S.pend[S.cierreP]; };
A.cerrar = () => { if (confirm(`¿Cerrar ${fmes(S.cierreP)}? Después ya no se podrá registrar ni cambiar nada en ese mes.`)) run(() => rpc('cerrar_mes', { p_periodo: S.cierreP }), 'Mes cerrado y sellado.'); };
A.publicar = () => run(() => rpc('publicar_cierre', { p_periodo: S.cierreP }), 'Resumen publicado.');
A['ver-sello'] = async () => { try { const r = await rpc('verificar_sello', { p_periodo: S.cierreP }); toast(r.coincide ? 'El sello recalculado coincide: nada cambió desde el cierre.' : 'ATENCIÓN: el sello no coincide. Algo cambió en el período.', !r.coincide); } catch (e) { toast(errMsg(e), true); } };
A['ir-cierre'] = p => { S.cierreP = p; draw(); };
A.integridad = async () => {
  const box = $('#integ'); box.innerHTML = '<p class="mut">Verificando…</p>';
  try { const r = await rpc('verificar_integridad', {}); box.innerHTML = r.length ? `<div class="note"><b>Se encontraron ${r.length} problema(s).</b>${tbl(['Problema', 'Tabla', 'Registro', 'Detalle'], r.map(x => ({ cells: [esc(x.problema), esc(x.tabla), esc(x.registro), esc(x.detalle)] })))}</div>` : '<div class="note ok">Huellas verificadas: la bitácora está intacta y cada registro coincide con su historia.</div>'; }
  catch (e) { box.innerHTML = `<div class="note">${esc(errMsg(e))}</div>`; }
};
A['cerrar-historia'] = () => openM({ k: 'cerrar-historia' });
A['rechazado-reintentar'] = async id => {
  const l = rechazados(), x = l[+id]; if (!x) return;
  try { await rpc(x.fn, x.args); setRechazados(l.filter((_, i) => i !== +id)); toast(`«${x.etiqueta}» quedó registrado.`); await refresh(); }
  catch (e) { if (!esRed(e)) { l[+id] = { ...x, error: errMsg(e), rechazado_at: new Date().toISOString() }; setRechazados(l); } toast(errMsg(e), true); }
  if (rechazados().length) renderModal(true); else closeM(); draw();
};
A['rechazado-descartar'] = id => {
  const l = rechazados(), x = l[+id]; if (!x || !confirm(`¿Descartar «${x.etiqueta}»? Hazlo solo si ya lo registraste de otra forma o no corresponde.`)) return;
  setRechazados(l.filter((_, i) => i !== +id)); if (rechazados().length) renderModal(true); else closeM(); draw();
};
A['historia-otro'] = () => { Object.assign(S.modal, { rev: null, filas: null, archivo: null }); renderModal(true); };
A['historia-importar'] = async () => {
  const m = S.modal; if (!m?.filas) return;
  const n = await run(() => rpc('importar_historia', { p_filas: m.filas }));
  if (n !== false) { toast(`${n === true ? 0 : n} movimientos importados.`); closeM(); }
};
A.conc = id => { const [m, l] = id.split('|'); run(() => rpc('conciliar', { p_mov: m, p_linea: l }), 'Conciliado.'); };
A.desconc = id => run(() => rpc('desconciliar', { p_linea: id }), 'Conciliación deshecha.');
A['enlace-usar'] = async () => {
  const { k, v } = S.pub.r, soltar = ocupar(S.boton, 'Abriendo…');
  debeClave(k); S.recovery = true;
  const { error } = await sb.auth.verifyOtp({ token_hash: v, type: k === 'i' ? 'invite' : 'recovery' });
  soltar?.();
  if (error) { debeClave(''); S.recovery = false; S.pub.err = errMsg(error); draw(); return; }
  history.replaceState(null, '', location.pathname); S.pub = null; draw();
};
A['enlace-otro'] = () => { history.replaceState(null, '', location.pathname); S.pub = null; S.authMode = 'reset'; draw(); };
A.invitar = async id => { await enviarInvitacion(id); };
A['pub-confirmar'] = async () => { try { S.pub.hecho = await rpc('confirmar_entrega_enlace', { p_token: S.pub.r.v }); } catch (e) { S.pub.err = errMsg(e); } draw(); };
A['mfa-enroll'] = async () => {
  try { const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Tesorería ' + new Date().toISOString().slice(0, 10) }); if (error) throw error; openM({ k: 'mfa', factor: data.id, qr: data.totp?.qr_code, secret: data.totp?.secret }); }
  catch (e) { toast(errMsg(e), true); }
};
A.exportar = async () => {
  toast('Preparando la exportación…');
  try {
    await cargarXLSX();
    const tablas = ['v_movimientos', 'v_asientos', 'conteos', 'recibos', 'compromisos', 'personas', 'acuerdos', 'obligaciones', 'v_cuotas', 'bienes', 'anulaciones', 'arqueos', 'cierres', 'observaciones', 'observacion_respuestas', 'adjuntos', 'cartola_lineas', 'fondos', 'custodias', 'categorias', 'config'];
    const wb = XLSX.utils.book_new();
    // Las horas van en hora de Chile, como en la app: un culto de las 13:00 no aparece a las 16:00 (hora UTC).
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Exportación de la tesorería'], [`Generada el ${fts(new Date().toISOString())} (hora de Chile).`],
      ['Todas las horas (columnas que terminan en _at, la hora de la bitácora y otras) están en hora de Chile continental: −03 en verano, −04 en invierno.'],
      ['Las fechas sin hora (fecha del hecho, vencimientos) son días de calendario y no cambian.'],
      ['En la hoja bitacora, la columna ts_utc guarda la hora original en UTC: es la que usa el sello encadenado (hash).']]), 'Léeme');
    for (const t of tablas) {
      let rows; try { rows = await all(t, t === 'config' ? 'id' : t === 'v_asientos' ? 'folio' : t === 'cierres' ? 'periodo' : t.startsWith('v_cuotas') ? 'vencimiento' : 'id'); } catch { rows = []; }
      const plano = rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v && typeof v === 'object' ? JSON.stringify(v) : horaChile(v)])));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(plano.length ? plano : [{ sin_datos: '' }]), t.replace(/^v_/, '').slice(0, 31));
    }
    if (has('admin', 'tesorero', 'aprobador', 'revisor')) { const bit = await all('bitacora'); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bit.map(b => ({ ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, horaChile(v)])), ts_utc: b.ts ? new Date(b.ts).toISOString() : b.ts, datos: JSON.stringify(b.datos) }))), 'bitacora'); }
    XLSX.writeFile(wb, `tesoreria-exportacion-${hoy()}.xlsx`);
    toast('Exportación descargada.');
  } catch (e) { toast(errMsg(e), true); }
};
A['exportar-adj'] = async () => {
  toast('Descargando adjuntos…');
  try {
    const { zipSync } = await import('./vendor/fflate-0.8.2.js');
    const files = {}, lista = await all('adjuntos', 'subido_at');
    for (let i = 0; i < lista.length; i += 50) {
      const parte = lista.slice(i, i + 50), { data } = await sb.storage.from('respaldos').createSignedUrls(parte.map(a => a.path), 600);
      for (const [j, d] of (data || []).entries()) { if (!d?.signedUrl) continue; const r = await fetch(d.signedUrl); files[parte[j].path] = new Uint8Array(await r.arrayBuffer()); }
    }
    files['indice.csv'] = new TextEncoder().encode('path;entidad;entidad_id;tipo_doc;numero;emisor;fecha_doc;sha256;subido_at_hora_chile\n' + lista.map(a => [a.path, a.entidad, a.entidad_id, a.tipo_doc, a.numero, a.emisor, a.fecha_doc, a.sha256, horaChile(a.subido_at)].map(celdaCsv).join(';')).join('\n'));
    bajar(zipSync(files), `tesoreria-adjuntos-${hoy()}.zip`, 'application/zip');
  } catch (e) { toast(errMsg(e), true); }
};
async function cargarXLSX() { if (window.XLSX) return; await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'vendor/xlsx-0.18.5.full.min.js'; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el lector de Excel.')); document.head.append(s); }); }
function bajar(data, name, type) { const u = URL.createObjectURL(new Blob([data], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }

/* ---------- lectura de archivos (cartola e historia) ---------- */
// Cómo se entiende una cartola (montos, fechas, columnas, el estado de cuenta de Mercado Pago) está en web/cartola.js, con su prueba.
function csvRows(text) { const first = text.split(/\r?\n/).find(l => l.trim()) || ''; const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]; const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows.filter(r => r.some(x => String(x).trim())); }
async function leerArchivo(file) {
  // S19: solo planillas propias y de tamaño razonable (la librería de Excel tiene avisos de seguridad al leer archivos armados para dañar)
  if (!file) throw new Aviso('Elige un archivo.');
  if (!/\.(xlsx|xls|csv|txt)$/i.test(file.name)) throw new Aviso('El archivo debe ser Excel (.xlsx) o CSV.');
  if (file.size > 5 * 1024 * 1024) throw new Aviso('El archivo supera 5 MB. Divide la planilla o expórtala como CSV.');
  if (/\.xlsx?$/i.test(file.name)) { await cargarXLSX(); const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }); }
  const buf = await file.arrayBuffer(); let text = new TextDecoder('utf-8').decode(buf); if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); return csvRows(text);
}
/* =========================== envío de formularios =========================== */
const F = {};
const fv = f => Object.fromEntries(new FormData(f));
F.auth = async (f, mode) => {
  const v = fv(f);
  if (mode === 'reset') { const { error } = await sb.auth.resetPasswordForEmail(emailNormalizar(v.e), { redirectTo: PRINCIPAL || location.origin + location.pathname }); toast(error ? errMsg(error) : 'Si el correo existe, te llegará un enlace.', !!error); return; }
  const { error } = await sb.auth.signInWithPassword({ email: emailNormalizar(v.e), password: v.p }); if (error) { toast(errMsg(error), true); f.elements.p?.select?.(); return; }
  S.avisoSalida = null; await revisarMfa();
};
F.mfa = async f => {
  const { data } = await sb.auth.mfa.listFactors(); const fac = (data?.totp || []).find(x => x.status === 'verified');
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fac.id, code: fv(f).c }); if (error) return toast('Código incorrecto.', true);
  S.mfa = null; rpc('registrar_sesion', {}).catch(() => { }); refresh();
};
F['mfa-enroll'] = async f => { const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: S.modal.factor, code: fv(f).c }); if (error) return toast('Código incorrecto.', true); closeM(); toast('Segundo factor activado.'); draw(); };
F.newpass = async f => { const { error } = await sb.auth.updateUser({ password: fv(f).p }); if (error) return toast(errMsg(error), true); const era = debeClave(); S.recovery = false; debeClave(''); toast(era === 'i' ? 'Contraseña creada. Ya puedes usar la tesorería.' : 'Contraseña actualizada.'); f.reset(); draw(); };
F.init = f => run(() => rpc('inicializar', { p_nombre: fv(f).n }), 'Listo. Configura la iglesia y agrega en Personas a quien será tesorero.').then(() => { location.hash = 'config'; });
// Une el registro recién hecho con su línea de la cartola. Si falla no se pierde nada: el registro ya existe y la pantalla de Cartola lo ofrece para unir.
async function unirLinea(mov, linea) {
  try { await rpc('conciliar', { p_mov: mov, p_linea: linea }); toast('Registrado y unido a la cartola.'); }
  catch (e) { toast('Quedó registrado, pero no se unió a la cartola: ' + errMsg(e) + ' Únelo desde la lista.', true); }
}
F.mov = async (f) => {
  const v = fv(f), [k, id] = (f.dataset.id || '').split(':');
  const args = { p_tipo: v.tipo, p_fondo: +v.fondo, p_monto: num(v.monto), p_fecha: v.fecha, p_custodia: +v.custodia || null, p_glosa: v.glosa, p_categoria: +v.categoria || null, p_medio: v.medio,
    p_persona: v.persona || null, p_acuerdo: v.acuerdo || null, p_fondo_destino: +v.fondo_destino || null, p_custodia_destino: +v.custodia_destino || null, p_signo: v.signo ? +v.signo : null,
    p_corrige: k === 'corrige' || k === 'ajuste' ? id : null, p_cuota: k === 'cuota' ? id : null, p_obligacion: k === 'obligacion' ? id : null, p_conteo: S.modal.conteo?.id || null, p_cliente: uuid() };
  const lin = k === 'linea' ? id : null;
  const ok = await run(async () => { const mid = await rpc('registrar_movimiento', args); await subir(f, 'movimiento', mid); if (lin) await unirLinea(mid, lin); }, k === 'cuota' ? 'Pago registrado.' : k === 'obligacion' ? 'Abono registrado.' : lin ? null : 'Movimiento registrado.'); if (ok) closeM();
};
F['gasto-dia'] = async (f) => {
  const v = fv(f), c = S.modal.conteo;
  const ok = await run(async () => { const mid = await rpc('registrar_movimiento', { p_tipo: 'egreso', p_fondo: c.fondo_id, p_monto: num(v.monto), p_fecha: c.fecha, p_custodia: +v.custodia, p_glosa: v.glosa, p_categoria: +v.categoria, p_medio: 'efectivo', p_persona: v.persona || null, p_conteo: c.id, p_cliente: uuid() }); await subir(f, 'movimiento', mid); }, 'Gasto registrado aparte de la ofrenda.'); if (ok) closeM();
};
F.conteo = async f => {
  const v = fv(f), hubo = !!v.hubo;
  const args = { p_fecha: v.fecha, p_reunion: v.reunion, p_hubo: hubo, p_efectivo: hubo ? num(v.efectivo) : 0, p_transferencias: hubo ? num(v.transferencias) : 0, p_destino: v.destino || 'general', p_destinatario: v.destinatario || null, p_observaciones: v.obs || null, p_cliente: uuid() };
  try { const r = await enviarOEncolar('crear_conteo', args, `Conteo ${v.reunion} ${fdate(v.fecha)}`); closeM(); toast(r.ok ? 'Conteo guardado. Falta que el segundo contador lo confirme.' : 'Sin señal: el conteo quedó guardado en este teléfono y se enviará solo.'); if (r.ok) { await load(); } draw(); }
  catch (e) { toast(errMsg(e), true); }
};
F['conteo-ok'] = (f, e) => { const v = fv(f); run(() => rpc('confirmar_conteo', { p_id: f.dataset.id, p_efectivo: num(v.efectivo), p_transferencias: num(v.transferencias) }), 'Conteo confirmado. Ahora el tesorero confirma que recibió el dinero.'); };
F['conteo-recibir'] = f => { const v = fv(f); run(() => rpc('recibir_conteo', { p_id: f.dataset.id, p_caja: +v.caja || null, p_cuenta: +v.cuenta || null, p_acuerdo: v.acuerdo || null }), 'Recibido. Los ingresos quedaron en el libro.'); };
F.recibo = async f => {
  const v = fv(f), cli = uuid(), adj = f.querySelector('input[type=file]')?.files?.length, lin = f.dataset.id?.startsWith('linea:') ? f.dataset.id.slice(6) : null;
  if (!lin) try { localStorage.setItem('tes-ult-custodia', v.custodia); } catch { }
  const args = { p_persona: v.persona, p_clase: v.clase, p_monto: num(v.monto), p_medio: v.medio, p_custodia: +v.custodia, p_fecha: v.fecha || null, p_compromiso: v.compromiso || null, p_periodo: v.clase === 'cuota' ? v.periodo : null, p_glosa: null, p_cliente: cli, p_capturado: new Date().toISOString() };
  try {
    const r = await enviarOEncolar('registrar_recibo', args, `Recibo de ${pname(v.persona)} por ${clp(num(v.monto))}`);
    if (!r.ok) { closeM(); toast('Sin señal: el recibo quedó guardado en este teléfono. Al sincronizar se le asigna el folio.'); draw(); return; }
    if (adj) await subir(f, 'recibo', r.data.id);
    await load();
    if (lin) { const mov = S.movs.find(m => m.recibo_id === r.data.id); if (mov) { await unirLinea(mov.id, lin); await load(); } }
    draw(); openM({ k: 'recibo', id: r.data.id }); if (!lin) toast('Recibo ' + fol('R', r.data.folio) + ' emitido.');
  } catch (e) { toast(errMsg(e), true); }
};
F.anular = async f => { const [ent, id] = f.dataset.id.split(':'); const ok = await run(() => rpc('solicitar_anulacion', { p_entidad: ent, p_id: id, p_motivo: fv(f).motivo }), 'Solicitud enviada. Un aprobador debe resolverla.'); if (ok) closeM(); };
F['anul-no'] = async f => { const ok = await run(() => rpc('resolver_anulacion', { p_id: f.dataset.id, p_aprobar: false, p_nota: fv(f).nota }), 'Anulación rechazada.'); if (ok) closeM(); };
F.rechazar = async f => { const ok = await run(() => rpc('aprobar_movimiento', { p_mov: f.dataset.id, p_aprobar: false, p_nota: fv(f).nota }), 'Rechazado.'); if (ok) closeM(); };
F.justificar = async f => { const ok = await run(() => rpc('justificar', { p_mov: f.dataset.id, p_texto: fv(f).t }), 'Justificación guardada.'); if (ok) { closeM(); if (S.pend[S.cierreP]) A.pendientes(); } };
F['asignar-acuerdo'] = async f => { const ok = await run(() => rpc('asignar_acuerdo', { p_mov: f.dataset.id, p_acuerdo: fv(f).acuerdo }), 'Acuerdo asignado.'); if (ok) openM({ k: 'mov', id: f.dataset.id }); };
F.adjuntar = async f => { const [ent, id] = f.dataset.id.split(':'); const ok = await run(async () => { if (!await subir(f, ent, id)) throw new Error('Elige un archivo.'); }, 'Comprobante adjunto.'); if (ok) closeM(); };
F['entrega-foto'] = async f => { const id = f.dataset.id; const ok = await run(async () => { if (!await subir(f, 'movimiento', id)) throw new Error('Adjunta la foto.'); await rpc('confirmar_entrega', { p_mov: id, p_via: 'foto', p_nota: fv(f).nota || null }); }, 'Entrega confirmada.'); if (ok) closeM(); };
F.persona = async f => {
  const v = fv(f), id = f.dataset.id || null, ent = v.tipo === 'entidad';
  const args = { p_id: id, p_nombre: ent ? v.nombre : nombreUnir(v.nombres, v.apellido_paterno, v.apellido_materno), p_tipo: v.tipo, p_email: v.email || null, p_telefono: telefonoUnir(v.pais, v.telefono) || null,
    p_rut: v.rut || null, p_cargo: v.cargo || null, p_directorio: !ent && !!v.directorio, p_familiar_directorio: !ent && !!v.familiar, p_familia: ent ? null : v.familia || null,
    p_consentimiento: !ent && !!v.consent, p_consentimiento_fecha: ent ? null : v.consent_fecha || null, p_consentimiento_medio: ent ? null : v.consent_medio || null, p_activo: id ? !!v.activo : true,
    p_nombres: ent ? null : v.nombres, p_apellido_paterno: ent ? null : v.apellido_paterno, p_apellido_materno: ent ? null : v.apellido_materno || null };
  const ok = await run(() => rpc('guardar_persona', args), 'Ficha guardada.');
  if (ok) closeM();
};
F.meta = async f => {
  const v = fv(f), id = f.dataset.id || null;
  const ok = await run(() => rpc('guardar_meta', { p_id: id, p_nombre: v.nombre, p_tipo: v.mtipo || null, p_obligacion: v.obligacion || null, p_fondo: v.fondo ? +v.fondo : null, p_monto: v.monto ? num(v.monto) : null,
    p_desde: v.desde || null, p_hasta: v.hasta || null, p_mostrar: v.mostrar || 'ambos', p_visible: v.visible || 'tesoreria', p_notas: v.notas || null, p_activa: id ? !!v.activa : true }), id ? 'Meta guardada.' : 'Meta creada.');
  if (ok) closeM();
};
F.roles = async f => {
  const roles = new FormData(f).getAll('r'), t = fv(f).tope, invita = !!fv(f).invitar && roles.length > 0, id = f.dataset.id;
  const ok = await run(() => rpc('asignar_roles', { p_persona: id, p_roles: roles, p_tope: t === '' ? null : num(t) }), 'Roles actualizados.'); if (!ok) return;
  closeM(); if (invita) await enviarInvitacion(id, 'Roles actualizados. ');
};
// El correo para que la persona cree su contraseña lo envía la función «invitar» de Supabase: es la única que usa la clave secreta.
const invitable = p => !!p && p.tipo === 'persona' && p.activo && !p.anonimizado && !!p.email && !p.user_id && p.roles.length > 0;
async function enviarInvitacion(id, antes = '') {
  const p = S.personas.find(x => x.id === id);
  return run(async () => {
    const { error } = await sb.functions.invoke('invitar', { body: { persona: id } });
    if (error) throw new Aviso(antes + await motivoInvitacion(error));
    S.llamadas?.add('asignar_roles');   // solo cambió la ficha
  }, `${antes}Invitación enviada a ${p?.email || 'su correo'}. Pídele que revise también el correo no deseado.`);
}
async function motivoInvitacion(error) {
  let c = null; try { c = await error.context.json(); } catch { }
  if (error.name === 'FunctionsFetchError' && navigator.onLine === false) return 'No se envió la invitación: no hay conexión.';
  if (error.name === 'FunctionsFetchError' || error.context?.status === 404) return 'No se envió la invitación: el envío de invitaciones aún no está instalado en Supabase.';
  const cod = c?.code || '';
  if (cod === 'email_address_not_authorized') return 'No se envió la invitación: falta configurar el servicio de correo en Supabase.';
  if (cod === 'P0001') return c.message;
  return 'No se envió la invitación: ' + errMsg({ code: cod, message: c?.message || '', status: error.context?.status });
}
F.anonimizar = async f => { const ok = await run(() => rpc('anonimizar_persona', { p_id: f.dataset.id, p_motivo: fv(f).motivo }), 'Datos retirados.'); if (ok) closeM(); };
F.compromiso = async f => { const v = fv(f); const ok = await run(() => rpc('guardar_compromiso', { p_id: null, p_persona: f.dataset.id, p_fondo: S.fondos.find(x => x.clave === 'templo')?.id, p_cuota: num(v.cuota), p_periodicidad: v.periodicidad, p_inicio: v.inicio, p_fin: v.fin || null, p_activo: true }), 'Compromiso guardado.'); if (ok) openM({ k: 'persona', id: f.dataset.id }); };
F.acuerdo = async f => { const v = fv(f); const ok = await run(async () => { const id = await rpc('registrar_acuerdo', { p_fecha: v.fecha, p_organo: v.organo, p_numero: v.numero || null, p_materia: v.materia, p_vigente_hasta: v.hasta || null }); await subir(f, 'acuerdo', id); }, 'Acuerdo registrado.'); if (ok) closeM(); };
F.bien = async f => { const v = fv(f), id = f.dataset.id || null;
  const ok = await run(() => rpc('guardar_bien', { p_id: id, p_nombre: v.nombre, p_categoria: v.categoria, p_cantidad: num(v.cantidad) || 1, p_ubicacion: v.ubicacion || null,
    p_responsable: v.responsable || null, p_fecha: v.fecha || null, p_valor: v.valor === '' ? null : num(v.valor), p_origen: v.origen, p_movimiento: v.movimiento || null,
    p_estado: v.estado, p_notas: v.notas || null }), id ? 'Cambios guardados.' : 'Bien agregado al inventario.');
  if (ok) closeM(); };
F['bien-baja'] = async f => { const v = fv(f); const ok = await run(() => rpc('dar_baja_bien', { p_id: f.dataset.id, p_fecha: v.fecha, p_motivo: v.motivo }), 'Bien dado de baja.'); if (ok) closeM(); };
F['oblig-acuerdo'] = async f => { const ok = await run(() => rpc('enlazar_acuerdo_obligacion', { p_obligacion: f.dataset.id, p_acuerdo: fv(f).acuerdo }), 'Acuerdo enlazado.'); if (ok) closeM(); };
F.oblig = async f => { const v = fv(f); const ok = await run(() => rpc('guardar_obligacion', { p_tipo: v.tipo, p_nombre: v.nombre, p_acreedor: v.acreedor, p_persona: v.persona || null, p_documento: v.documento || null, p_fondo: +v.fondo, p_monto: num(v.monto), p_inicio: v.inicio, p_dia_pago: num(v.dia) || null, p_notas: null, p_acuerdo: v.acuerdo || null }), 'Deuda guardada. Si tiene cuotas, carga su calendario.'); if (ok) closeM(); };
F.cuotas = async f => {
  const v = fv(f); let cuotas = [];
  if (v.tabla.trim()) cuotas = v.tabla.trim().split(/\n/).map(l => l.split(/[;\t]/).map(x => x.trim())).filter(r => r.length >= 3).map(r => ({ numero: num(r[0]), vencimiento: parseFecha(r[1]), monto: parseMonto(r[2]), capital: r[3] ? parseMonto(r[3]) : parseMonto(r[2]) }));
  else if (num(v.n) && v.primero && num(v.monto)) for (let i = 0; i < num(v.n); i++) { const d = new Date(v.primero + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + i); cuotas.push({ numero: i + 1, vencimiento: d.toISOString().slice(0, 10), monto: num(v.monto), capital: num(v.capital) || num(v.monto) }); }
  if (!cuotas.length || cuotas.some(c => !c.vencimiento || !c.monto)) return toast('Revisa la tabla: cada línea necesita número, vencimiento y monto.', true);
  const ok = await run(async () => { const n = await rpc('cargar_cuotas', { p_obligacion: f.dataset.id, p_cuotas: cuotas }); toast(n + ' cuotas cargadas.'); }); if (ok) closeM();
};
F.arqueo = async f => { const v = fv(f); const ok = await run(() => rpc('registrar_arqueo', { p_fecha: v.fecha, p_custodia: +v.custodia, p_contado: num(v.contado), p_nota: v.nota || null }), 'Arqueo registrado. Falta la confirmación de la segunda persona.'); if (ok) closeM(); };
F.obs = async f => { const v = fv(f); const ok = await run(() => rpc('crear_observacion', { p_entidad: v.entidad, p_referencia: v.ref || null, p_texto: v.texto, p_prioridad: v.prioridad, p_responsable: v.responsable || null, p_fecha_limite: v.limite || null }), 'Observación registrada.'); if (ok) closeM(); };
F['obs-resp'] = async f => { const v = fv(f); const ok = await run(() => rpc('responder_observacion', { p_id: f.dataset.id, p_texto: v.texto, p_estado: v.estado || null }), 'Respuesta guardada.'); if (ok) openM({ k: 'obs', id: f.dataset.id }); };
F.config = async f => { const v = fv(f); await run(() => rpc('guardar_config', { p_iglesia: v.iglesia, p_rut: v.rut || null, p_fecha_inicio: v.fecha_inicio || null, p_plazo: num(v.plazo), p_tope: num(v.tope), p_2fa: !!v.mfa, p_dias_gracia: num(v.gracia), p_url: v.url || null }), 'Configuración guardada.'); };
F.presidente = async f => { const v = fv(f); await run(() => rpc('designar_presidente', { p_persona: v.persona, p_acuerdo: v.acuerdo }), 'Presidente guardado.'); };
F.custodia = async f => { const v = fv(f), id = f.dataset.id; const ok = await run(() => rpc('guardar_custodia', { p_id: id ? +id : null, p_nombre: v.nombre, p_tipo: v.tipo, p_responsable: v.responsable || null, p_notas: v.notas || null, p_activo: id ? !!v.activo : true }), 'Custodia guardada.'); if (ok) closeM(); };
F.fondo = async f => { const v = fv(f), id = f.dataset.id; const ok = await run(() => rpc('guardar_fondo', { p_id: id ? +id : null, p_nombre: v.nombre, p_permite_secretario: !!v.sec, p_activo: id ? !!v.activo : true }), 'Fondo guardado.'); if (ok) closeM(); };
F.categoria = async f => { const v = fv(f), id = f.dataset.id, c = S.cats.find(x => x.id === +id); const ok = await run(() => rpc('guardar_categoria', { p_id: id ? +id : null, p_tipo: c?.tipo || v.tipo, p_nombre: v.nombre, p_entrega: !!v.entrega, p_renta: !!v.renta, p_activo: id ? !!v.activo : true }), 'Categoría guardada.'); if (ok) closeM(); };
F.apertura = async f => { const v = fv(f); const ok = await run(() => rpc('cargar_apertura', { p_fondo: +v.fondo, p_custodia: +v.custodia, p_monto: parseMonto(v.monto), p_fecha: v.fecha }), 'Saldo de apertura cargado.'); if (ok) closeM(); };
F.historia = async f => {
  try {
    const file = f.querySelector('input[type=file]').files[0], rows = await leerArchivo(file);
    if (!rows.length) throw new Error('El archivo está vacío.');
    const head = rows[0].map(h => String(h).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_'));
    const falta = ['fecha', 'fondo', 'tipo', 'categoria', 'monto'].filter(c => !head.includes(c));
    if (falta.length) throw new Error('Faltan columnas: ' + falta.join(', ') + '.');
    // Se conservan todas las filas con algún dato: una fila sin fecha o sin monto debe aparecer como error, no desaparecer
    const filas = rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]]))).filter(x => Object.values(x).some(v => String(v ?? '').trim()))
      .map(x => ({ ...x, fecha: x.fecha ? parseFecha(x.fecha) : '', monto: x.monto === '' || x.monto == null ? '' : Math.abs(parseMonto(x.monto)), tipo: String(x.tipo || '').toLowerCase().trim() }));
    const rev = await rpc('revisar_historia', { p_filas: filas });
    Object.assign(S.modal, { rev, filas, archivo: file.name }); renderModal(true);
  } catch (e) { toast(errMsg(e), true); }
};
F.comprobantes = async f => {
  try {
    const todos = [...(f.querySelector('input[type=file]').files || [])];
    if (!todos.length) throw new Aviso('Elige la carpeta de la tesorería anterior.');
    const folios = new Map(S.movs.filter(x => x.folio_original && x.origen === 'importado' && x.estado !== 'anulado').map(x => [x.folio_original, { id: x.id, fecha: x.fecha }]));
    if (!folios.size) throw new Aviso('Primero hay que importar la historia: los comprobantes se unen con sus movimientos.');
    const ix = todos.find(x => /indice.*\.csv$/i.test(x.name)), indice = ix ? leerIndiceTalonarios(await ix.text()) : {};
    const filas = unirComprobantes(todos.map(x => ({ ruta: x.webkitRelativePath || x.name, nombre: x.name, bytes: x.size })), folios, indice)
      .map((r, i) => ({ ...r, file: todos[i] })).filter(r => !r.oculto && !r.indice);
    const plan = planDeSubida(filas, folios, (id, nombre) => S.adj.some(a => a.entidad === 'movimiento' && a.entidad_id === id && a.nombre === nombre));
    delete S.pg.comprobantes;
    // elegir una carpeta no es escribir: cerrar la revisión no pide confirmación
    Object.assign(S.modal, { filas, plan, folios, carpeta: String(todos[0].webkitRelativePath || '').split('/')[0], sucio: false }); renderModal(true);
    const t = $('#md h2'); if (t) { t.tabIndex = -1; t.focus(); }
  } catch (e) { toast(errMsg(e), true); }
};
F['cerrar-historia'] = async f => { if (fv(f).c.trim().toUpperCase() !== 'CERRAR') return toast('Escribe CERRAR para confirmar.', true); const ok = await run(() => rpc('cerrar_historia', {}), 'Carga histórica cerrada.'); if (ok) closeM(); };
F.cartola = async f => { const v = fv(f); try { const l = lineasCartola(await leerArchivo(f.querySelector('input[type=file]').files[0])); if (!l.length) throw new Error('No se encontraron líneas con fecha y monto.'); const n = await rpc('importar_cartola', { p_custodia: +v.custodia, p_lineas: l }); toast(`${n} líneas nuevas (${l.length - n} ya estaban).`); await load(); closeM(); draw(); } catch (e) { toast(errMsg(e), true); } };
F.ignorar = async f => { const ok = await run(() => rpc('ignorar_linea', { p_linea: f.dataset.id, p_nota: fv(f).nota }), 'Línea ignorada.'); if (ok) closeM(); };

/* ---------- eventos ---------- */
// Un toque afuera cierra el diálogo solo si empezó y terminó afuera. Al marcar un texto para copiarlo es fácil soltar el mouse fuera
// del diálogo, y el navegador también lo cuenta como un clic ahí: antes eso lo cerraba.
let afuera = [false, false];
document.addEventListener('pointerdown', e => { afuera = [e.target.id === 'ov', false]; }, true);
document.addEventListener('pointerup', e => { afuera[1] = e.target.id === 'ov'; }, true);
document.addEventListener('click', e => {
  if (e.target.id === 'ov') { if (afuera[0] && afuera[1]) pedirCierre(); return; }
  if (e.target.closest('.skip')) { e.preventDefault(); $('#view').focus(); $('#view').scrollIntoView(); return; }   // sin cambiar la dirección: el # es la pantalla
  const env = e.target.closest('[data-enviado]'); if (env && env.dataset.enviado) rpc('marcar_recibo_enviado', { p_id: env.dataset.enviado }).catch(() => { });
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return; e.preventDefault(); if (b.dataset.enviando) return;
  mientras(b, () => A[b.dataset.a]?.(b.dataset.id, b), TEXTO_OCUPADO[b.dataset.a]);
});
// Mientras dura la acción se recuerda qué botón la pidió, para que run() pueda mostrar en él que se está guardando.
// Si la acción tarda más de un instante, el botón se marca ocupado (ocupar) hasta que termina; mientras tanto, otro toque no la repite.
function mientras(boton, accion, texto) {
  S.boton = boton; let r;
  try { r = accion(); }
  finally {
    let soltar = null, t = null;
    if (r && typeof r.then === 'function' && boton) { boton.dataset.enviando = '1'; t = setTimeout(() => { soltar = ocupar(boton, texto || 'Cargando…'); }, 120); }
    Promise.resolve(r).catch(() => { }).finally(() => { clearTimeout(t); soltar?.(); if (boton) delete boton.dataset.enviando; if (S.boton === boton) S.boton = null; });
  }
  return r;
}
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, boton = e.submitter || f.querySelector('button.guardar, button[type=submit], button:not([type])');
  if (f.dataset.enviando || boton?.dataset.enviando) return;   // ya se está enviando: un segundo Enter o toque no lo repite
  if (!validarFormulario(f)) return; delete f.dataset.escrito;
  const clave = f.dataset.f === 'auth' && f.dataset.id === 'reset' ? 'reset' : f.dataset.f;
  f.dataset.enviando = '1';
  const r = mientras(boton, () => F[f.dataset.f]?.(f, f.dataset.f === 'auth' ? f.dataset.id : e), TEXTO_OCUPADO[clave] || 'Guardando…');
  Promise.resolve(r).catch(() => { }).finally(() => { delete f.dataset.enviando; }); });
// Montos con punto de miles mientras se escriben; un error marcado se borra apenas se corrige.
document.addEventListener('input', e => {
  const t = e.target; if (!t?.dataset) return;
  if (S.modal && $('#md').contains(t)) S.modal.sucio = true;
  marcarEscrito(t);
  if (t.dataset.v?.startsWith('monto')) {
    // Una coma es un decimal: no se reordena nada, para que la persona vea exactamente lo que escribió y lo corrija.
    // (Antes los dígitos de después de la coma se pegaban al monto: «1250000,50» pasaba a ser 125 millones.)
    if (t.value.includes(',') || (/^insertFrom/.test(e.inputType || '') && /\.\d{1,2}$/.test(t.value.trim()))) { errorDeCampo(t, 'El monto va en pesos, sin decimales. Borra la coma y lo que sigue.'); enPalabras(t); return; }
    const der = t.value.slice(t.selectionStart ?? t.value.length).replace(/\D/g, '').length, d = t.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    t.value = d ? montoFormatear(d) : '';
    let i = t.value.length, c = 0; while (i > 0 && c < der) { if (/\d/.test(t.value[i - 1])) c++; i--; }
    try { t.setSelectionRange(i, i); } catch { }
    enPalabras(t);
  }
  if (t.dataset.v === 'email') { document.getElementById(t.id + '-sug')?.remove(); const dl = t.list; if (dl) dl.innerHTML = emailCompletar(t.value).map(x => `<option value="${esc(x)}"></option>`).join(''); }
  if (t.getAttribute('aria-invalid') === 'true') errorDeCampo(t, revisarCampo(t));
});
// Al salir de un campo: el RUT, el correo, el teléfono y los nombres quedan en su formato, y si algo no calza se avisa ahí mismo.
document.addEventListener('focusout', e => {
  const t = e.target; if (!t?.dataset || !t.form || !t.name) return;
  const k = t.dataset.v, v = String(t.value || '').trim();
  if (k === 'rut' && rutValido(v)) t.value = rutMostrar(v);
  if (k === 'email' && v) { t.value = emailNormalizar(v); sugerirCorreo(t); }
  if (k === 'telefono' && v) formatearTelefono(t);
  if ((k === 'nombres' || k === 'apellido') && v) t.value = nombrePropio(v);
  if ((v && k) || t.getAttribute('aria-invalid') === 'true') errorDeCampo(t, revisarCampo(t));
});
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset.pfil) return; const s = t.form?.elements[t.dataset.pfil]; if (!s) return;
  const q = t.value.trim().toLowerCase(), vis = [...s.options].filter(o => { const ok = !o.value || !q || o.text.toLowerCase().includes(q); o.hidden = !ok; return ok && o.value; });
  if (q && vis.length === 1 && s.value !== vis[0].value) { s.value = vis[0].value; s.dispatchEvent(new Event('change', { bubbles: true })); }
});
// Buscar en una lista: lo escrito queda guardado al momento y la tabla se repinta cuando la persona deja de teclear un instante.
let esperaBuscar = 0;
const buscarEnLista = k => { clearTimeout(esperaBuscar); esperaBuscar = 0; const L = LISTAS[k]; if (repintarLista(k) && L) decir(L.total ? (L.total === 1 ? '1 resultado.' : `${fnum(L.total)} resultados.`) : 'Sin resultados.'); };
document.addEventListener('input', e => { const t = e.target, k = t.dataset?.lq; if (k == null || !S.pg[k]) return; S.pg[k].q = t.value; S.pg[k].p = 0; clearTimeout(esperaBuscar); esperaBuscar = setTimeout(() => buscarEnLista(k), 250); });
document.addEventListener('keydown', e => { const t = e.target, k = t.dataset?.lq; if (k == null || e.key !== 'Enter') return; e.preventDefault(); if (esperaBuscar) buscarEnLista(k); t.blur(); });   // en el teléfono, «Buscar» cierra el teclado
document.addEventListener('toggle', e => { const k = e.target.dataset?.lfa; if (k != null && S.pg[k]) S.pg[k].abierto = e.target.open; }, true);
// Imprimir o guardar como PDF: las listas se pintan completas justo antes y vuelven a sus páginas después.
addEventListener('beforeprint', () => { imprimiendo = true; if (S.loaded && S.session) draw(); });
addEventListener('afterprint', () => { imprimiendo = false; if (S.loaded && S.session) draw(); });
document.addEventListener('change', e => {
  const t = e.target; marcarEscrito(t);
  if (t.dataset.flt && t.tagName === 'SELECT') { S.f[t.dataset.flt] = t.value; draw(); }
  if (t.dataset.lf) { const i = t.dataset.lf.lastIndexOf(':'), k = t.dataset.lf.slice(0, i), e2 = S.pg[k]; if (e2) { e2.f[t.dataset.lf.slice(i + 1)] = t.value; e2.p = 0; if (k === 'bitacora') cargarBitacora(); else if ($('#md').contains(t)) repintarLista(k); else draw(); } }
  if (t.dataset.saldof) { S.saldoF = t.value || hoy(); draw(); }
  if (t.dataset.cierrep && t.value) { S.cierreP = t.value; draw(); }
  if (t.dataset.balanio && t.value) { S.balAnio = +t.value; draw(); }
  if (t.dataset.metasver) { metasVer = t.value === 'monto' ? 'monto' : 'pct'; try { localStorage.setItem('tes-metas-ver', metasVer); } catch { } draw(); }
  if (t.name === 'pais' && t.form?.elements.telefono) { ajustarPais(t); if (S.modal) S.modal.sucio = true; }
  if (t.dataset.dyn && S.modal) { const k = t.dataset.dyn, val = t.type === 'checkbox' ? t.checked : t.value; rehacerModal({ [k]: k === 'fondo' ? +val : val, ...(k === 'persona' ? { clase: undefined, compromiso: undefined } : {}) }); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (S.modal) pedirCierre(); else cerrarToast(); return; }
  if (e.key !== 'Tab' || !S.modal) return;   // D14: el tabulador da la vuelta dentro del diálogo
  const f = [...$('#md').querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])')].filter(x => x.getClientRects().length && x.tabIndex >= 0 && !x.closest('[aria-hidden=true]'));
  if (!f.length) { e.preventDefault(); return; }
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
});
// Un grupo plegable de un formulario recuerda si quedó abierto cuando el diálogo se vuelve a dibujar.
document.addEventListener('toggle', e => { const d = e.target; if (S.modal && d.dataset?.k && $('#md').contains(d)) S.modal[d.dataset.k] = d.open; marcarDesplazables(); }, true);
addEventListener('hashchange', () => { cerrarRecorrido(false); const r = rutaPublica(); if (r) { cargarPublica(r); return; } if (S.pub) { S.pub = null; } if (location.hash.slice(1) === 'bitacora') { S.logListo = false; S.logError = null; } closeM(); draw(); scrollTo(0, 0); });
// Ayuda y Salir llevan su ícono; la palabra ya está en la página
for (const id of ['ayuda', 'salir']) $('#' + id).insertAdjacentHTML('afterbegin', ico(id));
$('#salir').addEventListener('click', async () => {
  const n = cola().length + rechazados().length;
  if (n && !confirm(`Hay ${n} registro(s) guardados en este teléfono que no se han registrado. Si sales, se borran del teléfono. ¿Salir igual?`)) return;
  borrarCopiaLocal(); await sb.auth.signOut();
});

/* ---------- robustez: errores inesperados, inactividad y versión de la base ---------- */
// Un error que nadie atajó no deja la pantalla muda: se muestra en español y el detalle queda en la consola.
addEventListener('unhandledrejection', e => { console.error('[tesorería] error sin atender', e.reason); toast(errMsg(e.reason), true); });
addEventListener('error', e => { if (!e.filename || !e.filename.startsWith(location.origin)) return; console.error('[tesorería]', e.message, e.filename, e.lineno); toast('Ocurrió un problema inesperado. Recarga la página y, si se repite, avisa al administrador.', true); });

// S16: la sesión se cierra sola tras INACTIVIDAD_MIN minutos sin uso (un teléfono o un computador que quedó abierto). Avisa dos minutos antes.
// La actividad se comparte entre pestañas. Lo guardado sin señal no se borra: se envía cuando su dueño vuelve a entrar.
const AK = 'tes-actividad';
let actividad = Date.now(), anotada = 0, avisoInactividad = false;
function marcar() {
  const t = Date.now(); actividad = t;
  if (t - anotada > 15000) { anotada = t; try { localStorage.setItem(AK, String(t)); } catch { } }
  if (avisoInactividad) { avisoInactividad = false; draw(); }
}
['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => addEventListener(ev, marcar, { capture: true, passive: true }));
function ultimaActividad() { let otra = 0; try { otra = Number(localStorage.getItem(AK)) || 0; } catch { } return Math.max(actividad, otra); }
async function cerrarPorInactividad() {
  try { localStorage.removeItem(CK); } catch { }
  avisoInactividad = false; S.avisoSalida = `La sesión se cerró porque pasaron ${INACTIVIDAD_MIN} minutos sin uso. Vuelve a entrar para seguir.`;
  closeM(); try { await sb.auth.signOut(); } catch { }
}
function revisarInactividad() {
  if (!S.session) return;
  const quieto = Date.now() - ultimaActividad();
  if (quieto >= INACTIVIDAD_MIN * 60000) cerrarPorInactividad();
  else if (quieto >= (INACTIVIDAD_MIN - 2) * 60000 && !avisoInactividad) { avisoInactividad = true; draw(); }
}
setInterval(revisarInactividad, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarInactividad(); });

// Si la base quedó en una versión anterior a la que esta app necesita, el administrador ve qué hacer. La app sigue funcionando.
async function revisarEsquema() {
  if (!has('admin', 'tesorero')) return;
  let v = 0; try { v = Number(await rpc('version_esquema', {})) || 0; } catch (e) { if (esRed(e)) return; }
  const atras = v < ESQUEMA_MINIMO; if (atras !== !!S.esquemaAtras) { S.esquemaAtras = atras; draw(); }
}

/* ---------- sesión ---------- */
async function revisarMfa() {
  try { const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') { S.mfa = 'verificar'; draw(); return false; } } catch { }
  S.mfa = null; rpc('registrar_sesion', {}).catch(() => { }); return true;
}
let lastUser = null;
// Con las plantillas de Supabase sin cambiar, el correo de invitación abre la sesión directo: igual debe crear su contraseña antes de seguir.
if (/[#&]type=invite\b/.test(location.hash)) debeClave('i');
sb.auth.onAuthStateChange((ev, session) => {
  S.session = session;
  if (!session) { if (S.recovery) { S.recovery = false; debeClave(''); } }
  else if (ev === 'PASSWORD_RECOVERY' || debeClave()) { S.recovery = true; if (!debeClave()) debeClave('c'); }
  const uid = session?.user?.id || null;
  if (uid === lastUser && ev !== 'SIGNED_IN') { draw(); return; }
  // Otra persona en este mismo equipo, o nadie: lo que se buscó, se filtró o se trajo para la anterior (bitácora, balance, pendientes) no se le muestra.
  if (uid !== lastUser) Object.assign(S, { pg: {}, f: {}, pend: {}, bal: null, acomp: null, log: [], logTotal: 0, logListo: false, logCargando: false, logError: null, logDesde: null, logFoco: null, logTurno: (S.logTurno || 0) + 1 });
  lastUser = uid;
  if (!session) { Object.assign(S, { loaded: false, personas: [], mfa: null }); draw(); return; }
  if (!S.loaded) draw();   // recién entró: «Cargando la tesorería…» en vez del formulario de entrada mientras llegan los datos
  setTimeout(async () => {
    try { const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') { S.mfa = 'verificar'; draw(); return; } } catch { }
    try { await rpc('vincular_usuario'); } catch { } actividad = Date.now(); await refresh(); revisarEsquema();
  }, 0);
});
trasladar();
const rp = rutaPublica(); if (rp) cargarPublica(rp);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
iniciarControles({ ico, hoy: hoyCL });   // fechas en español y listas con buscador (web/controles.js)
draw();

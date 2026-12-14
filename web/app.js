// Tesorería IAR · app web (HTML + JS sin compilar). Toda escritura pasa por funciones de la base (RPC).
// Lógica de negocio y controles: supabase/schema.sql. Este archivo solo muestra datos y llama esas funciones.
// S14: las librerías se sirven desde el propio sitio (web/vendor), con la huella publicada por npm verificada al copiarlas
const { createClient } = window.supabase;
import * as CFG from './config.js';
import { Aviso, celdaCsv, errorEnEspanol, esErrorDeRed, mensajeDeCampo, montoLeer, montoFormatear, montoEnPalabras, rutValido, rutMostrar, emailValido, emailNormalizar, telefonoValido, telefonoMostrar, claveRevisar, largoDe, FECHA_MIN, FECHA_MAX } from './validar.js';
const { SUPABASE_URL, SUPABASE_ANON_KEY } = CFG;
// Opcionales en config.js: minutos sin uso antes de cerrar la sesión y dirección del sitio de la iglesia (enlace «Sitio de la iglesia»).
const INACTIVIDAD_MIN = Number(CFG.INACTIVIDAD_MIN) > 0 ? Number(CFG.INACTIVIDAD_MIN) : 30;
const PORTAL_URL = /^https:\/\//.test(CFG.PORTAL_URL || '') ? CFG.PORTAL_URL : '';
const IGLESIA = String(CFG.IGLESIA || '').slice(0, 120);
const ESQUEMA_MINIMO = 20261214;   // versión de supabase/schema.sql que esta app necesita (función version_esquema)

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
const mesAnt = p => { const d = new Date(+p.slice(0, 4), +p.slice(5, 7) - 2, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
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
const PEND = { sin_respaldo: 'Sin comprobante', sin_aprobacion: 'Sin aprobación', sin_confirmacion: 'Entrega sin confirmar', conteo_abierto: 'Conteo sin cerrar', anulacion_pendiente: 'Anulación por resolver', arqueo_sin_segunda_firma: 'Arqueo sin segunda firma' };
const EST = { vigente: ['Vigente', 't-ok'], por_aprobar: ['Por aprobar', 't-pe'], rechazado: ['Rechazado', 't-gr'], anulado: ['Anulado', 't-gr'], por_confirmar: ['Por confirmar', 't-pe'], confirmado: ['Confirmado', 't-pe'], recibido: ['Recibido', 't-ok'], solicitada: ['Solicitada', 't-pe'], aprobada: ['Aprobada', 't-ok'], rechazada: ['Rechazada', 't-gr'], pendiente: ['Pendiente', 't-pe'], aclarada: ['Aclarada', 't-ok'], por_ajustar: ['Por ajustar', 't-pe'], preparado: ['Preparado', 't-pe'], cerrado: ['Cerrado', 't-ok'], confirmada: ['Confirmada', 't-ok'] };
const tag = (t, c = '') => `<span class="tag ${c}">${esc(t)}</span>`;
const est = e => tag(...(EST[e] || [e, 't-gr']));
const opts = (o, sel, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : '') + (Array.isArray(o) ? o.map(x => Array.isArray(x) ? x : [x, x]) : Object.entries(o)).map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('');
// tabla que en el teléfono se apila con la etiqueta de cada columna
// El botón envuelve solo la primera línea de la celda (un botón no puede contener bloques como <div>).
const filaBtn = (ab, c) => { const i = c.search(/<div|<p[\s>]|<ul/); return `<button type="button" class="fila" data-a="${ab[1]}" data-id="${ab[2]}">${i < 0 ? c : c.slice(0, i)}</button>${i < 0 ? '' : c.slice(i)}`; };
// D12: la primera celda de una fila que abre un detalle es un botón, para llegar con el teclado; un encabezado sin texto se anuncia como «Acciones»
const tbl = (heads, rows, empty = 'Sin registros.') => rows.length ? `<div class="scroll"><table class="stack"><thead><tr>${heads.map(h => `<th scope="col" class="${h.startsWith('$') ? 'n' : ''}">${esc(h.replace(/^\$/, '')) || '<span class="sr">Acciones</span>'}</th>`).join('')}</tr></thead><tbody>${rows.map(r => { const ab = /data-a="([^"]+)" data-id="([^"]*)"/.exec(r.attrs || ''); return `<tr${r.attrs ? ' ' + r.attrs : ''}>${r.cells.map((c, i) => `<td data-l="${esc(heads[i].replace(/^\$/, ''))}" class="${heads[i].startsWith('$') ? 'n' : ''}">${ab && i === 0 ? filaBtn(ab, String(c ?? '')) : c ?? ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${esc(empty)}</div>`;

/* ---------- estado ---------- */
const S = { session: null, recovery: false, loaded: false, offline: !navigator.onLine, cfg: {}, fondos: [], custodias: [], cats: [], personas: [], acuerdos: [], movs: [], conteos: [], recibos: [], compromisos: [], obligs: [], cuotas: [], anuls: [], arqueos: [], cierres: [], obs: [], resp: [], adj: [], cartola: [], log: [], ec: null,
  modal: null, busy: false, mfa: null, pub: null, f: { fondo: '', mes: hoy().slice(0, 7), tipo: '', estado: '', q: '', lim: 100 }, cierreP: mesAnt(hoy().slice(0, 7)), saldoF: hoy(), pend: {} };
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
  if (!staff()) return [['mios', 'Mis aportes'], ['cuenta', 'Mi cuenta']];
  if (soloConteo()) return [['inicio', 'Inicio'], ['ofrendas', 'Ofrendas'], ['cuenta', 'Mi cuenta']];
  return [['inicio', 'Inicio'], ['ofrendas', 'Ofrendas'], ...(veAportes() ? [['recibos', 'Recibos del templo']] : []), ['libro', 'Libro'], ['saldos', 'Saldos y arqueo'],
    ...(has('aprobador') ? [['aprobar', 'Por aprobar']] : []), ['cierre', 'Cierre mensual'], ['balance', 'Balance anual'], ['obligaciones', 'Obligaciones'], ['personas', 'Personas'], ['acuerdos', 'Acuerdos'],
    ['revision', 'Revisión'], ...(has('tesorero') ? [['cartola', 'Cartola']] : []), ...(has('admin', 'tesorero', 'aprobador', 'revisor') ? [['bitacora', 'Bitácora']] : []),
    ...(has('admin', 'tesorero') ? [['config', 'Configuración']] : []), ['cuenta', 'Mi cuenta']];
};
// D2: cinco grupos en la fila principal; las pestañas del grupo van en una segunda fila
const GRUPOS = [['inicio', 'Inicio', ['inicio']], ['registrar', 'Registrar', ['ofrendas', 'recibos']], ['libro', 'Libro', ['libro', 'saldos', 'obligaciones', 'acuerdos']],
  ['control', 'Control', ['aprobar', 'cierre', 'balance', 'revision', 'cartola', 'bitacora']], ['ajustes', 'Ajustes', ['personas', 'config', 'cuenta']]];
function navHtml(v) {
  const vs = VIEWS(), nombre = Object.fromEntries(vs), cnt = k => k === 'aprobar' && nAprobar() ? ` <span class="cnt">${nAprobar()}</span>` : '';
  const grupos = GRUPOS.map(([g, t, ks]) => [g, t, ks.filter(k => nombre[k])]).filter(([, , ks]) => ks.length);
  if (vs.length <= 4 || grupos.length < 3) return { nav: vs.map(([k, t]) => `<a href="#${k}" class="${k === v ? 'on' : ''}"${k === v ? ' aria-current="page"' : ''}>${t}${cnt(k)}</a>`).join(''), sub: '' };
  const act = grupos.find(([, , ks]) => ks.includes(v)) || grupos[0];
  return {
    nav: grupos.map(([g, t, ks]) => `<a href="#${ks[0]}" class="${g === act[0] ? 'on' : ''}"${g === act[0] ? ' aria-current="true"' : ''}>${ks.length === 1 ? nombre[ks[0]] : t}${ks.includes('aprobar') ? cnt('aprobar') : ''}</a>`).join(''),
    sub: act[2].length > 1 ? act[2].map(k => `<a href="#${k}" class="${k === v ? 'on' : ''}"${k === v ? ' aria-current="page"' : ''}>${nombre[k]}${cnt(k)}</a>`).join('') : ''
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
async function load() {
  const [cfg, personas] = await Promise.all([sb.from('config').select('*').maybeSingle().then(r => r.data || {}), all('personas', 'nombre')]);
  Object.assign(S, { cfg, personas });
  if (!me()) { S.loaded = true; return; }
  if (!staff()) { const [ec, ent, fondos] = await Promise.all([rpc('estado_cuenta', {}), rpc('mis_entregas', {}), all('fondos')]); Object.assign(S, { ec, entregas: ent || [], fondos, loaded: true }); return; }
  const pc = rpc('conteos_por_confirmar', {});
  if (soloConteo()) {
    const [fondos, custodias, cats, conteos, anuls, adj, ciegos, arqueos, eq] = await Promise.all([all('fondos'), all('custodias'), all('categorias', 'nombre'),
      all('conteos', 'folio', false), all('anulaciones', 'solicitado_at', false), all('adjuntos', 'subido_at'), pc, rpc('arqueos_por_confirmar', {}), rpc('equipo', {})]);
    Object.assign(S, { fondos, custodias, cats, conteos: unirCiegos(conteos, ciegos), anuls, adj, arqueos: arqueos || [], acuerdos: [], movs: [], recibos: [], compromisos: [], obligs: [], cuotas: [],
      cierres: [], obs: [], resp: [], cartola: [], personas: [...personas, ...(eq || []).filter(x => !personas.some(p => p.id === x.id)).map(x => ({ ...x, roles: [], activo: true }))], loaded: true });
    guardarCache(); return;
  }
  const [fondos, custodias, cats, acuerdos, movs, conteos, recibos, compromisos, obligs, cuotas, anuls, arqueos, cierres, obs, resp, adj, cartola, ciegos] = await Promise.all([
    all('fondos'), all('custodias'), all('categorias', 'nombre'), all('acuerdos', 'fecha', false), all('v_movimientos', 'folio', false), all('conteos', 'folio', false),
    all('recibos', 'folio', false), all('compromisos', 'inicio'), all('obligaciones', 'created_at'), all('v_cuotas', 'vencimiento'), all('anulaciones', 'solicitado_at', false),
    all('arqueos', 'folio', false), all('cierres', 'periodo', false), all('observaciones', 'created_at', false), all('observacion_respuestas', 'created_at'), all('adjuntos', 'subido_at'),
    has('tesorero') ? all('cartola_lineas', 'fecha', false) : [], pc]);
  Object.assign(S, { fondos, custodias, cats, acuerdos, movs, conteos: unirCiegos(conteos, ciegos), recibos, compromisos, obligs, cuotas, anuls, arqueos, cierres, obs, resp, adj, cartola, loaded: true });
  guardarCache();
}
// S8: los conteos por confirmar de otra persona llegan sin montos (la base no los entrega)
function unirCiegos(conteos, ciegos) {
  const l = [...conteos, ...(ciegos || []).filter(x => !conteos.some(c => c.id === x.id)).map(x => ({ ...x, estado: 'por_confirmar', efectivo: null, transferencias: null, ciego: true }))];
  return l.sort((a, b) => b.folio - a.folio);
}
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
const FLUJO = ['movs', 'conteos', 'recibos', 'cuotas', 'obligs', 'anuls', 'arqueos'];
const CAMBIA = Object.assign(Object.fromEntries(['crear_conteo', 'confirmar_conteo', 'recibir_conteo', 'registrar_recibo', 'registrar_movimiento', 'aprobar_movimiento', 'justificar',
  'confirmar_entrega', 'solicitar_anulacion', 'registrar_arqueo', 'confirmar_arqueo'].map(f => [f, FLUJO])),
  { adjuntar: [...FLUJO, 'adj'], asignar_roles: ['personas'], crear_observacion: ['obs', 'resp'], responder_observacion: ['obs', 'resp'] });
const CARGAS = {
  conteos: async () => ({ conteos: unirCiegos(await all('conteos', 'folio', false), await rpc('conteos_por_confirmar', {})) }),
  movs: async () => ({ movs: soloConteo() ? [] : await all('v_movimientos', 'folio', false) }), recibos: async () => ({ recibos: soloConteo() ? [] : await all('recibos', 'folio', false) }),
  cuotas: async () => ({ cuotas: soloConteo() ? [] : await all('v_cuotas', 'vencimiento') }), obligs: async () => ({ obligs: soloConteo() ? [] : await all('obligaciones', 'created_at') }),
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
  S.llamadas = new Set();
  try { const r = await fn(); const ll = S.llamadas; S.llamadas = null; S.bal = null; if (ok) toast(ok); await recargar(ll); draw(); return r === undefined || r === null || r === '' || r === false ? true : r; }
  catch (e) { toast(errMsg(e), true); return false; }
  finally { S.busy = false; S.llamadas = null; document.body.style.cursor = ''; document.body.classList.remove('ocupado'); $('#view').removeAttribute('aria-busy'); }
}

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
addEventListener('online', () => { S.offline = false; refresh(); });
addEventListener('offline', () => { S.offline = true; draw(); });

/* ---------- archivos (A6: se guarda la huella y nunca se reemplaza) ---------- */
async function shrink(f) {
  if (!/^image\/(jpeg|png|webp)/.test(f.type) || f.size < 700000) return f;
  try { const bm = await createImageBitmap(f); const k = Math.min(1, 1800 / Math.max(bm.width, bm.height)); const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); return b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f; } catch { return f; }
}
const sha256 = async blob => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
async function subirArchivo(f0, entidad, id, meta = {}) {
  const f = await shrink(f0);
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
  setTimeout(() => ($('#md').querySelector('input:not([type=file]):not([type=hidden]),select,textarea') || $('#md')).focus(), 30);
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
      else if (el.type === 'email') { el.dataset.v = 'email'; el.autocapitalize = 'none'; el.spellcheck = false; }
      else if (el.name === 'telefono') { el.dataset.v = 'telefono'; el.type = 'tel'; el.autocomplete = 'tel'; el.placeholder ||= '9 1234 5678'; if (el.value) el.value = telefonoMostrar(el.value); }
      else if (el.type === 'password' && el.getAttribute('autocomplete') === 'new-password') el.dataset.v = 'clave';
      if (texto && !(el.maxLength > 0)) { const n = largoDe(f.dataset.f, el.name); if (n) el.maxLength = n; }
      if (el.type === 'date') { el.min ||= FECHA_MIN; el.max ||= FECHA_MAX; }
      if (el.required) { el.setAttribute('aria-required', 'true'); if (el.id) etiquetas.find(l => l.htmlFor === el.id)?.classList.add('req'); }
      if (el.type === 'file' && !el.getAttribute('aria-label') && !etiquetas.some(l => l.htmlFor === el.id && el.id)) el.setAttribute('aria-label', 'Comprobante: foto o PDF');
    }
  }
}
function enPalabras(el) {
  const p = el.nextElementSibling; if (!p?.classList.contains('palabras')) return;
  const r = montoLeer(el.value, { permiteCero: true }); p.textContent = r.ok && r.valor > 0 ? montoEnPalabras(r.valor) : '';
}
function errorDeCampo(el, msg) {
  el.id ||= 'c' + Math.random().toString(36).slice(2, 9);
  const id = el.id + '-err', desc = new Set((el.getAttribute('aria-describedby') || '').split(' ').filter(Boolean)); let p = document.getElementById(id);
  if (!msg) { el.removeAttribute('aria-invalid'); p?.remove(); desc.delete(id); }
  else {
    if (!p) { p = document.createElement('p'); p.id = id; p.className = 'err-campo'; const ancla = el.nextElementSibling?.classList.contains('palabras') ? el.nextElementSibling : ['checkbox', 'radio'].includes(el.type) ? (el.closest('.seg') || el.closest('label') || el) : el; ancla.insertAdjacentElement('afterend', p); }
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
    else if (k === 'telefono' && !telefonoValido(v)) msg = 'Escribe el teléfono con sus 9 dígitos (por ejemplo 9 1234 5678) o con el código de país.';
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
    let c = l.nextElementSibling; if (c && /^(DIV|SPAN)$/.test(c.tagName)) { const cs = c.querySelectorAll('input:not([type=hidden]),select,textarea'); c = cs.length === 1 ? cs[0] : null; }
    if (!c || !/^(INPUT|SELECT|TEXTAREA)$/.test(c.tagName) || c.type === 'hidden') continue;
    if (!c.id) c.id = pre + (++n); l.htmlFor = c.id;
  }
}
function renderModal(force) {
  const m = S.modal; if (!m) return; if (m.form && !force) return;
  const ae = document.activeElement; if (!force && ae && $('#md').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
  const h = MODALS[m.k](m.id, m); if (h == null) { closeM(); return; }
  $('#md').innerHTML = '<button type="button" class="sec x no-print" data-a="close">Cerrar</button>' + h;
  etiquetar($('#md'), 'mc'); prepararFormularios($('#md')); const h2 = $('#md').querySelector('h2'); if (h2) { h2.id = 'md-t'; $('#md').setAttribute('aria-labelledby', 'md-t'); } else $('#md').removeAttribute('aria-labelledby');
  if (m.k === 'firma') iniciarFirma();
  formDinamico(); thumbs();
}

/* ---------- páginas públicas (sin sesión) ---------- */
function rutaPublica() {
  const h = location.hash;
  if (h.startsWith('#v=')) return { k: 'v', v: decodeURIComponent(h.slice(3)) };
  if (h.startsWith('#e=')) return { k: 'e', v: decodeURIComponent(h.slice(3)) };
  if (h === '#resumen') return { k: 'r' };
  return null;
}
async function cargarPublica(r) {
  S.pub = { r, cargando: true }; draw();
  try {
    if (r.k === 'v') S.pub.data = await rpc('verificar_recibo', { p_codigo: r.v });
    if (r.k === 'r') S.pub.data = await rpc('resumen_publico', {});
  } catch (e) { S.pub.err = errMsg(e); }
  S.pub.cargando = false; draw();
}
function publicaView() {
  const { r, data, err, cargando, hecho } = S.pub;
  if (cargando) return '<p class="mut">Cargando…</p>';
  if (err) return `<div class="card narrow"><p>${esc(err)}</p></div>`;
  if (r.k === 'v') return data ? `<div class="card narrow"><h2>Recibo ${fol('R', data.folio)}</h2><p class="mut">${esc(data.iglesia)}</p><dl class="dl"><dt>Estado</dt><dd>${data.estado === 'vigente' ? tag('Vigente', 't-ok') : tag('Anulado', 't-pe')}</dd><dt>Fecha</dt><dd>${fdate(data.fecha)}</dd><dt>Concepto</dt><dd>${data.clase === 'cuota' ? 'Cuota ' + esc(data.periodo ? fmes(data.periodo) : '') : 'Aporte'} al fondo del templo</dd><dt>Monto</dt><dd class="tot">${clp(data.monto)}</dd><dt>Medio</dt><dd>${esc(MEDIOS[data.medio])}</dd><dt>Registrado</dt><dd>${fts(data.registrado_at)}</dd></dl><p class="small mut">Este recibo existe en el sistema de tesorería con los datos de arriba. Por privacidad no se muestra el nombre.</p></div>` : '<div class="card narrow"><h2>Recibo no encontrado</h2><p>El código no corresponde a ningún recibo. Revisa que esté bien escrito.</p></div>';
  if (r.k === 'e') return hecho ? (hecho.ok ? `<div class="card narrow"><h2>Gracias</h2><p>Quedó registrado que recibiste ${clp(hecho.monto)} de ${esc(hecho.iglesia)} el ${fdate(hecho.fecha)}.</p></div>` : '<div class="card narrow"><h2>Enlace no válido</h2><p>Este enlace ya se usó o no corresponde a una entrega pendiente.</p></div>')
    : `<div class="card narrow"><h2>Confirmar que recibiste el dinero</h2><p>Tesorería registró una entrega a tu nombre. Presiona el botón solo si ya recibiste el dinero.</p><button data-a="pub-confirmar" style="width:100%">Sí, lo recibí</button></div>`;
  if (r.k === 'r') { const ms = data?.meses || []; return `<h2>Resumen de tesorería · ${esc(data?.iglesia || '')}</h2><p class="mut">Cifras agregadas por fondo de cada mes cerrado y publicado. No incluye datos de personas.</p>${ms.length ? ms.map(m => resumenHTML(m.resumen, m.sello, m.cerrado_at)).join('') : '<div class="empty">Aún no hay meses publicados.</div>'}`; }
  return '';
}
function resumenHTML(r, sello, cerradoAt) {
  return `<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">${fmes(r.periodo)}</h3><div class="grid">${(r.fondos || []).map(f => `<div><b>${esc(f.fondo)}</b><dl class="dl"><dt>Saldo inicial</dt><dd>${sclp(f.inicial)}</dd><dt>Entradas</dt><dd style="color:var(--ok)">+${clp(f.entradas)}</dd><dt>Salidas</dt><dd style="color:var(--alerta)">−${clp(f.salidas)}</dd><dt>Saldo final</dt><dd><b>${sclp(f.final)}</b></dd></dl>${(f.conceptos || []).length ? `<table><tbody>${f.conceptos.map(c => `<tr><td>${esc(c.concepto)}</td><td class="n">${sclp(c.total)}</td></tr>`).join('')}</tbody></table>` : ''}</div>`).join('')}</div>
  ${(r.obligaciones || []).length ? `<h3>Deudas</h3>${r.obligaciones.map(o => `<p>${esc(o.nombre)}: saldo ${clp(o.saldo)} de ${clp(o.monto)} (${Math.round((1 - o.saldo / o.monto) * 100)}% pagado)</p><div class="bar" style="width:${Math.max(0, Math.min(100, (1 - o.saldo / o.monto) * 100))}%"></div>`).join('')}` : ''}
  ${sello ? `<p class="small mut sello">Sello del cierre${cerradoAt ? ' (' + fts(cerradoAt) + ')' : ''}: <code>${esc(sello)}</code></p>` : ''}</div>`;
}

/* ---------- acceso ---------- */
function authView() {
  if (S.recovery) return `<div class="card narrow"><h2>Nueva contraseña</h2><form data-f="newpass"><label for="np">Contraseña nueva</label><input id="np" name="p" type="password" minlength="10" maxlength="72" required autocomplete="new-password" aria-describedby="np-ay"><p class="small mut" id="np-ay">Al menos 10 caracteres. Una frase de varias palabras es más segura y más fácil de recordar.</p><button style="margin-top:14px">Guardar contraseña</button></form></div>`;
  const reset = S.authMode === 'reset';
  return `<div class="card narrow ingreso"><picture><source srcset="marca/logo-horizontal-blanco.png" media="(prefers-color-scheme: dark)"><img class="logo-ingreso" src="marca/logo-horizontal-negro.png" width="797" height="246" alt="${esc(IGLESIA || S.cfg.iglesia || 'Logo de la iglesia')}"></picture>
  ${S.avisoSalida ? `<p class="note" role="status">${esc(S.avisoSalida)}</p>` : ''}<h2>${reset ? 'Recuperar contraseña' : 'Entrar a la tesorería'}</h2>
  <form data-f="auth" data-id="${reset ? 'reset' : 'in'}"><label for="ae">Correo</label><input id="ae" name="e" type="email" required autocomplete="email">
  ${reset ? '<p class="small mut">Si la iglesia configuró el envío de correos, te llegará un enlace. Si no, pide al administrador una contraseña temporal.</p>' : '<label for="ap">Contraseña</label><input id="ap" name="p" type="password" minlength="6" required autocomplete="current-password">'}
  <button style="margin-top:16px;width:100%">${reset ? 'Enviar enlace' : 'Entrar'}</button></form>
  <div class="row sp small" style="margin-top:12px">${reset ? '<button class="lnk" data-a="authmode" data-id="in">Volver</button>' : '<button class="lnk" data-a="authmode" data-id="reset">Olvidé mi contraseña</button>'}<a href="#resumen">Ver resumen publicado</a></div>
  <p class="small mut">Cada persona tiene su propio usuario; no se comparten cuentas. Si aún no tienes uno, pídelo al administrador.</p>
  ${PORTAL_URL ? `<p class="small"><a href="${esc(PORTAL_URL)}" rel="noopener">Volver al sitio de la iglesia</a></p>` : ''}</div>`;
}
function mfaView() {
  return `<div class="card narrow"><h2>Segundo factor</h2><p>Escribe el código de 6 dígitos de tu aplicación de autenticación.</p><form data-f="mfa"><label for="mc">Código</label><input id="mc" name="c" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" title="Escribe los 6 dígitos del código." required><button style="margin-top:14px;width:100%">Verificar</button></form></div>`;
}
function gateView() {
  const e = S.session.user.email;
  if (!S.cfg.inicializado) return `<div class="card narrow"><h2>Configurar la tesorería</h2><p>Eres la primera persona en entrar. Quedarás como administrador técnico y comisión revisora. El rol de tesorero se lo asignas en Personas a quien asuma la tesorería: nadie puede darse roles a sí mismo.</p><form data-f="init"><label for="in">Tu nombre completo</label><input id="in" name="n" required><button style="margin-top:14px">Comenzar</button></form></div>`;
  return `<div class="card narrow"><h2>Tu cuenta aún no está habilitada</h2><p>Entraste como <b>${esc(e)}</b>. Pide al administrador que te agregue en Personas con este mismo correo y te asigne un rol. Luego presiona el botón.</p><button class="sec" data-a="recargar">Ya me agregaron</button></div>`;
}

/* ---------- dibujo ---------- */
// Cada pantalla lleva un título principal (h1): el primer h2 de la vista se sube de nivel. Sus formularios quedan preparados para validar.
// Si la vista no tiene más h2, sus subtítulos (h3) pasan a h2 con la misma apariencia, para que los niveles no se salten.
function pintar(html) {
  let h = html.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/, '<h1$1>$2</h1>');
  if (h !== html && !/<h2[\s>]/.test(h)) h = h.replace(/<h3(\s[^>]*)?>/g, (m, a = '') => /class="/.test(a) ? `<h2${a.replace('class="', 'class="h3 ')}>` : `<h2 class="h3"${a}>`).replace(/<\/h3>/g, '</h2>');
  const v = $('#view'); v.innerHTML = h; etiquetar(v, 'vc'); prepararFormularios(v);
}
function avisos() {
  const adm = has('admin');
  return (avisoInactividad ? `<div class="netbar" role="alert">La sesión se cerrará en menos de dos minutos por inactividad. <button class="lnk" data-a="seguir">Seguir conectado</button></div>` : '')
    + (S.esquemaAtras ? `<div class="netbar err">La base de datos está en una versión anterior a la de esta app. ${adm ? 'Vuelve a ejecutar supabase/schema.sql en el editor SQL de Supabase: no borra datos.' : 'Avisa al administrador.'}</div>` : '');
}
function draw() {
  const p = me(), logged = !!S.session;
  $('#brand-i').textContent = S.cfg.iglesia && S.cfg.iglesia !== 'Mi iglesia' ? S.cfg.iglesia : IGLESIA;
  document.title = 'Tesorería' + (S.cfg.iglesia ? ' · ' + S.cfg.iglesia : '');
  $('#who').textContent = p ? p.nombre.split(' ')[0] : logged ? S.session.user.email : '';
  $('#who').title = p ? p.nombre + ' · ' + p.roles.map(r => ROLES[r]).join(', ') : '';
  $('#salir').hidden = !logged;
  const q = cola().length;
  const rz = rechazados().length;
  $('#net').innerHTML = avisos() + (rz ? `<div class="netbar err">${rz} registro(s) guardado(s) sin señal fueron rechazados al enviarlos y no quedaron en la tesorería. <button class="lnk" data-a="m" data-id="rechazados">Ver y resolver</button></div>` : '') + (S.offline || q ? `<div class="netbar">${S.offline ? 'Sin conexión. ' : ''}${q ? `${q} registro(s) guardado(s) en este teléfono, se enviarán al volver la señal. <button class="lnk" data-a="sync">Enviar ahora</button>` : 'Puedes registrar ofrendas y recibos; se enviarán después.'}</div>` : '');
  document.body.classList.toggle('fuera', !logged || !!S.pub);
  if (S.pub) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(publicaView()); return; }
  if (!logged || S.recovery) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; if (!$('#view form[data-f=auth]') || S.authPintado !== (S.recovery ? 'r' : S.authMode || 'in') + (S.avisoSalida || '')) { pintar(authView()); S.authPintado = (S.recovery ? 'r' : S.authMode || 'in') + (S.avisoSalida || ''); } return; }
  S.authPintado = null;
  if (S.mfa === 'verificar') { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(mfaView()); return; }
  if (!S.loaded) { $('#view').innerHTML = '<p class="mut" role="status">Cargando…</p>'; return; }
  if (!p) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#sub').innerHTML = ''; pintar(gateView()); return; }
  const v = view();
  $('#hero').innerHTML = v === 'inicio' && veTes() && S.fondos.length ? S.fondos.filter(f => f.activo).map((f, i) => `<a href="#saldos" class="hk"><small>Saldo ${esc(f.nombre)}</small><div class="${i ? 's' : 'big'}">${sclp(saldo(a => a.fondo === f.id))}</div></a>`).join('') : '';
  const nv = navHtml(v); $('#nav').innerHTML = nv.nav; $('#sub').innerHTML = nv.sub;
  // D3: la pestaña activa siempre a la vista
  for (const n of [$('#nav'), $('#sub')]) { const on = n.querySelector('.on'); if (on && n.scrollWidth > n.clientWidth) n.scrollLeft = Math.max(0, on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2); }
  const a = document.activeElement, aid = a?.id, ss = a?.selectionStart;
  pintar(V[v]());
  if (aid && !$('#md').contains(a)) { const n = document.getElementById(aid); if (n && n !== a) { n.focus(); try { if (ss != null) n.setSelectionRange(ss, ss); } catch { } } }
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
  return `<div class="row sp" style="margin-bottom:14px"><h2 style="margin:0">Hola, ${esc(p.nombre.split(' ')[0])}</h2><span class="small mut">Hoy ${fdate(hoy())}</span></div>
  <div class="acts"><button class="big-act" data-a="m" data-id="conteo-nuevo">Contar ofrenda</button></div>
  <h3>Conteos que esperan tu confirmación</h3>
  ${porConf.length ? porConf.map(c => `<div class="card row sp"><div><b>${esc(c.reunion)}</b> · ${fdate(c.fecha)}<div class="small mut">Contó ${esc(pname(c.contador1_id))}. Cuenta tú el dinero sin mirar su registro y anota lo que te dé.</div></div><button data-a="m" data-id="conteo:${esc(c.id)}">Confirmar mi conteo</button></div>`).join('') : '<div class="empty">No hay conteos esperando a un segundo contador.</div>'}
  ${arq.length ? `<h3>Arqueos que esperan una segunda firma</h3>${arq.map(a => `<div class="card row sp"><div><b>${esc(cname(a.custodia_id))}</b> · ${fdate(a.fecha)} · contado ${clp(a.contado)}<div class="small mut">Registró ${esc(pname(a.persona1_id))}. Firma solo si estuviste en el conteo.</div></div><button class="sec" data-a="arqueo-ok" data-id="${esc(a.id)}">Confirmar como segunda persona</button></div>`).join('')}` : ''}
  <h3>Tus últimos conteos</h3>${tbl(['Folio', 'Fecha', 'Reunión', 'Estado'], mios.map(c => ({ attrs: `class="clk" data-a="m" data-id="conteo:${esc(c.id)}"`, cells: [fol('C', c.folio), fdate(c.fecha), esc(c.reunion), est(c.estado)] })), 'Aún no registras conteos.')}`;
}
// D12: lista de pasos para dejar el sistema listo; desaparece cuando todo está hecho
function pasosAdmin() {
  const act = S.personas.filter(x => x.activo && !x.anonimizado), con = r => act.filter(x => (x.roles || []).includes(r));
  const tes = con('tesorero'), apr = con('aprobador').filter(x => !tes.some(t => t.id === x.id));
  const l = [
    [!!(S.cfg.iglesia && S.cfg.fecha_inicio), 'Datos de la iglesia y fecha de inicio del registro oficial', 'config'],
    [S.custodias.length > 0, 'Al menos una custodia (caja o cuenta bancaria)', 'config'],
    [tes.length > 0, 'Una persona con el rol de tesorero', 'personas'],
    [apr.length > 0, 'Un aprobador que no sea el tesorero', 'personas'],
    [con('contador').length >= 2, 'Dos contadores para las ofrendas', 'personas'],
    [!!S.cfg.historia_cerrada, 'Saldo de apertura e historia cargados y la carga cerrada por un aprobador', has('aprobador') ? 'aprobar' : 'config']];
  if (l.every(x => x[0])) return '';
  return `<div class="card" style="margin-bottom:16px"><h3 style="margin-top:0">Para dejar lista la tesorería</h3><p class="small mut" style="margin:0">${l.filter(x => x[0]).length} de ${l.length} pasos hechos.</p><ul class="pasos">${l.map(([ok, t, h]) => `<li><span class="${ok ? 'ok' : 'no'}" aria-hidden="true">${ok ? '✓' : '○'}</span><span>${ok ? esc(t) : `<a href="#${h}">${esc(t)}</a>`}<span class="sr">${ok ? ' (hecho)' : ' (pendiente)'}</span></span></li>`).join('')}</ul></div>`;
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
  const acc = [
    has('contador') && `<button class="big-act" data-a="m" data-id="conteo-nuevo">Contar ofrenda</button>`,
    has('receptor', 'tesorero') && `<button class="big-act" data-a="m" data-id="recibo-nuevo">Emitir recibo</button>`,
    has('tesorero', 'secretario') && `<button class="big-act sec" data-a="m" data-id="mov-nuevo">Registrar movimiento</button>`,
    has('aprobador') && nAprobar() && `<a class="big-act warn" href="#aprobar">Por aprobar (${nAprobar()})</a>`].filter(Boolean).join('');
  const pasos = has('admin') ? pasosAdmin() : null;
  return `<div class="row sp" style="margin-bottom:14px"><h2 style="margin:0">Hola, ${esc(p.nombre.split(' ')[0])}</h2><span class="small mut">Hoy ${fdate(hoy())}, hora de Chile</span></div>
  ${pasos ? pasos : !S.cfg.fecha_inicio ? `<div class="note">Falta la fecha de inicio del registro oficial. Pídesela al administrador.</div>` : ''}
  ${!pasos && !S.custodias.length && S.cfg.fecha_inicio ? `<div class="note">Falta registrar al menos una custodia (caja o cuenta). Pídesela al administrador.</div>` : ''}
  ${acc ? `<div class="acts">${acc}</div>` : ''}
  ${venc.length ? `<div class="note"><b>Avisos de vencimiento</b>${venc.map(c => `<div>${esc(c.obligacion)} · cuota ${c.numero} de ${clp(c.monto)} ${c.vencimiento < hoy() ? '<b>vencida</b> el' : 'vence el'} ${fdate(c.vencimiento)}${c.pagado ? ` (pagado ${clp(c.pagado)})` : ''}</div>`).join('')}</div>` : ''}
  <div class="grid"><div class="card"><h3 style="margin-top:0">Pendientes</h3><ul class="pend">
  ${li(porConf.length, 'Conteos esperando al segundo contador', 'ofrendas')}${li(porRecibir.length, 'Conteos por recibir (tesorero)', 'ofrendas')}
  ${li(sinResp.length, 'Movimientos sin comprobante', 'libro')}${li(S.movs.filter(m => m.estado === 'por_aprobar').length, 'Movimientos por aprobar', has('aprobador') ? 'aprobar' : 'libro')}
  ${li(entregas.length, 'Entregas sin confirmar por quien recibe', 'libro')}${li(S.anuls.filter(a => a.estado === 'solicitada').length, 'Anulaciones por resolver', has('aprobador') ? 'aprobar' : 'libro')}
  ${li(arq.length, 'Arqueos sin segunda firma', 'saldos')}${li(obsA.length, 'Observaciones de la comisión abiertas', 'revision')}
  ${li(mesesAbiertos.length, 'Meses terminados sin cerrar' + (mesesAbiertos.length ? ': ' + mesesAbiertos.map(fmes).join(', ') : ''), 'cierre')}</ul></div>
  <div class="card"><h3 style="margin-top:0">Dónde está el dinero</h3>${tbl(['Custodia', '$Saldo'], S.custodias.map(c => ({ cells: [esc(c.nombre) + ` <span class="small mut">${esc(CUSTODIA_T[c.tipo])}</span>`, sclp(saldo(a => a.cust === c.id))] })), 'Sin custodias.')}
  <p class="small mut">Saldos calculados desde los movimientos. <a href="#saldos">Ver la suma que forma cada saldo</a>.</p></div></div>
  <h3>Últimos movimientos</h3>${movTable(S.movs.slice(0, 10))}`;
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
V.libro = () => {
  const f = S.f;
  let l = S.movs.filter(m => (!f.fondo || m.fondo_id === +f.fondo || m.fondo_destino_id === +f.fondo) && (!f.mes || m.fecha.startsWith(f.mes)) && (!f.tipo || m.tipo === f.tipo)
    && (!f.estado || (f.estado === 'sinresp' ? cuenta(m) && ['ingreso', 'egreso'].includes(m.tipo) && !m.con_respaldo : f.estado === 'tardio' ? m.tardio : f.estado === 'entrega' ? m.entrega_estado === 'por_confirmar' && cuenta(m) : m.estado === f.estado)));
  if (f.q) { const q = f.q.toLowerCase(); l = l.filter(m => [fol('M', m.folio), m.glosa, m.categoria, m.persona, m.registrado_por, m.custodia, m.folio_original].join(' ').toLowerCase().includes(q)); }
  const tot = l.filter(cuenta).reduce((s, m) => s + sign(m), 0);
  return `<div class="row sp"><h2>Libro de movimientos</h2><div class="row">${has('tesorero', 'secretario') ? '<button data-a="m" data-id="mov-nuevo">Registrar movimiento</button>' : ''}</div></div>
  <div class="f2" style="margin-bottom:10px"><div><label for="ff">Fondo</label><select id="ff" data-flt="fondo">${opts(S.fondos.map(x => [x.id, x.nombre]), f.fondo, 'Todos')}</select></div><div><label for="fm">Mes</label><input type="month" id="fm" data-flt="mes" value="${esc(f.mes)}"></div><div><label for="ft">Tipo</label><select id="ft" data-flt="tipo">${opts(TIPOS, f.tipo, 'Todos')}</select></div><div><label for="fe">Estado</label><select id="fe" data-flt="estado">${opts({ vigente: 'Vigente', por_aprobar: 'Por aprobar', rechazado: 'Rechazado', anulado: 'Anulado', sinresp: 'Sin comprobante', entrega: 'Entrega sin confirmar', tardio: 'Registro tardío' }, f.estado, 'Todos')}</select></div><div><label for="fq">Buscar</label><input id="fq" data-flt="q" value="${esc(f.q)}" placeholder="Folio, glosa, persona"></div></div>
  <p class="small mut">${l.length} movimientos${f.mes ? ' de ' + esc(fmes(f.mes)) : ''} · efecto neto ${sclp(tot)} (anulados y rechazados no suman)${f.mes ? ' · <button class="lnk" data-a="libro-todo">Ver todos los meses</button>' : ''}</p>${movTable(l.slice(0, f.lim || 100))}
  ${l.length > (f.lim || 100) ? `<p style="text-align:center"><button class="sec" data-a="libro-mas">Mostrar ${Math.min(100, l.length - (f.lim || 100))} más (quedan ${l.length - (f.lim || 100)})</button></p>` : ''}`;
};

/* ----- ofrendas ----- */
V.ofrendas = () => `<div class="row sp"><h2>Ofrendas por culto</h2>${has('contador') ? '<button data-a="m" data-id="conteo-nuevo">Contar ofrenda</button>' : ''}</div>
  <p class="mut" style="margin-top:0">Un registro por culto, también si no hubo ofrenda. Dos personas cuentan; cada una confirma con su usuario y el tesorero confirma que recibió el dinero. Los gastos pagados ese día se registran como egresos aparte.</p>
  ${tbl(['Folio', 'Fecha', 'Reunión', 'Destino', 'Estado', '$Efectivo', '$Transferencias'], S.conteos.map(c => { const ciego = c.estado === 'por_confirmar' && c.contador1_id !== me().id; return { attrs: `class="clk" data-a="m" data-id="conteo:${esc(c.id)}"`, cells: [fol('C', c.folio), fdate(c.fecha) + (c.tardio ? ' ' + tag('Tardío', 't-pe') : ''), esc(c.reunion), esc(DESTINOS[c.destino]) + (c.destinatario_id ? '<div class="small mut">' + esc(pname(c.destinatario_id)) + '</div>' : ''), c.hubo_ofrenda ? est(c.estado) : est(c.estado) + ' ' + tag('Sin ofrenda', 't-gr'), ciego ? '•••' : clp(c.efectivo), ciego ? '•••' : clp(c.transferencias)] }; }), 'Aún no hay conteos.')}`;

/* ----- recibos del templo ----- */
V.recibos = () => `<div class="row sp"><h2>Recibos del fondo del templo</h2>${has('receptor', 'tesorero') ? '<button data-a="m" data-id="recibo-nuevo">Emitir recibo</button>' : ''}</div>
  <p class="mut" style="margin-top:0">El folio lo asigna el sistema, sin huecos. Un recibo se anula con motivo y aprobación de otra persona; el anulado sigue visible. Solo tesorería, aprobadores y la comisión revisora ven estos datos.</p>
  ${tbl(['Folio', 'Fecha', 'Persona', 'Concepto', 'Medio', 'Estado', '$Monto'], S.recibos.map(r => ({ attrs: `class="clk" data-a="m" data-id="recibo:${esc(r.id)}"`, cells: [fol('R', r.folio), fdate(r.fecha) + (r.tardio ? ' ' + tag('Tardío', 't-pe') : ''), esc(pname(r.persona_id)), r.clase === 'cuota' ? 'Cuota ' + esc(fmes(r.periodo_cuota)) : 'Aporte', esc(MEDIOS[r.medio]) + (r.medio !== 'efectivo' && !adjDe('recibo', r.id).length && r.estado === 'vigente' ? ' ' + tag('Sin comprobante', 't-pe') : ''), est(r.estado), `<span style="${r.estado === 'anulado' ? 'text-decoration:line-through' : ''}">${clp(r.monto)}</span>`] })), 'Aún no hay recibos.')}`;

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
  ${tbl(['Folio', 'Fecha', 'Custodia', '$Contado', '$Calculado', '$Diferencia', 'Personas', 'Estado'], S.arqueos.map(a => ({ cells: [fol('A', a.folio), fdate(a.fecha), esc(cname(a.custodia_id)), clp(a.contado), sclp(a.saldo_calculado), `<b style="color:${a.diferencia ? 'var(--alerta)' : 'var(--ok)'}">${sclp(a.diferencia)}</b>`, esc(pname(a.persona1_id)) + (a.persona2_id ? ' y ' + esc(pname(a.persona2_id)) : ''),
    est(a.estado) + (a.estado === 'por_confirmar' && a.persona1_id !== me().id && has('tesorero', 'secretario', 'aprobador', 'revisor', 'contador') ? ` <button class="lnk" data-a="arqueo-ok" data-id="${esc(a.id)}">Confirmar como segunda persona</button>` : '') + (a.estado !== 'anulado' && has('tesorero', 'secretario') ? ` <button class="lnk" data-a="m" data-id="anular:arqueo:${esc(a.id)}">Anular</button>` : '')] })), 'Aún no hay arqueos.')}`;
};

/* ----- por aprobar ----- */
V.aprobar = () => {
  const movs = S.movs.filter(m => m.estado === 'por_aprobar'), an = S.anuls.filter(a => a.estado === 'solicitada');
  return `<h2>Por aprobar</h2><p class="mut" style="margin-top:0">Quien registra no aprueba. Nadie aprueba un pago a sí mismo o a un familiar; en ese caso debe hacerlo otro aprobador, con el acuerdo adjunto.</p>
  ${!S.cfg.historia_cerrada && S.movs.some(m => m.origen === 'importado' || m.origen === 'apertura') ? `<div class="card"><h3 style="margin-top:0">Carga inicial por revisar</h3><p class="small">Hay ${S.movs.filter(m => m.origen === 'apertura').length} saldos de apertura y ${S.movs.filter(m => m.origen === 'importado').length} movimientos históricos cargados. Revisa los saldos contra el registro oficial y cierra la carga: la debe cerrar un aprobador que no la haya cargado.</p><button class="warn" data-a="cerrar-historia">Revisar y cerrar la carga</button></div>` : ''}
  <h3>Movimientos (${movs.length})</h3>${movTable(movs)}
  <h3>Solicitudes de anulación (${an.length})</h3>${tbl(['Registro', 'Motivo', 'Pidió', 'Fecha', ''], an.map(a => ({ cells: [anulRef(a), esc(a.motivo), esc(pname(a.solicitado_por)), fts(a.solicitado_at),
    a.solicitado_por === me().id ? '<span class="small mut">La debe resolver otra persona</span>' : `<div class="row"><button data-a="anul-ok" data-id="${esc(a.id)}">Aprobar anulación</button><button class="sec" data-a="m" data-id="anul-no:${esc(a.id)}">Rechazar</button></div>`] })), 'No hay solicitudes.')}`;
};
function anulRef(a) {
  if (a.entidad === 'movimiento') { const m = S.movs.find(x => x.id === a.registro); return m ? `<button class="lnk" data-a="m" data-id="mov:${esc(m.id)}">${fol('M', m.folio)}</button> ${esc(m.glosa)} · ${clp(m.monto)}` : 'Movimiento'; }
  if (a.entidad === 'recibo') { const r = S.recibos.find(x => x.id === a.registro); return r ? `<button class="lnk" data-a="m" data-id="recibo:${esc(r.id)}">${fol('R', r.folio)}</button> ${clp(r.monto)}` : 'Recibo'; }
  if (a.entidad === 'conteo') { const c = S.conteos.find(x => x.id === a.registro); return c ? `<button class="lnk" data-a="m" data-id="conteo:${esc(c.id)}">${fol('C', c.folio)}</button> ${esc(c.reunion)} ${fdate(c.fecha)}` : 'Conteo'; }
  const q = S.arqueos.find(x => x.id === a.registro); return q ? `${fol('A', q.folio)} arqueo ${fdate(q.fecha)}` : 'Arqueo';
}

/* ----- cierre mensual ----- */
V.cierre = () => {
  const p = S.cierreP, c = S.cierres.find(x => x.periodo === p), pend = S.pend[p];
  const bloq = pend ? pend.filter(x => !x.justificacion) : null;
  return `<div class="row sp no-print"><h2>Cierre mensual</h2><input type="month" id="cp" aria-label="Mes del cierre" data-cierrep="1" value="${esc(p)}" style="width:auto"></div>
  <div class="only-print"><img src="marca/logo-horizontal-negro.png" alt="" width="180" height="58"><p class="h-imp">${esc(S.cfg.iglesia || '')} · Cierre de tesorería</p></div>
  <div class="card" style="margin-bottom:16px"><div class="row sp"><h3 style="margin:0">${fmes(p)}</h3>${c ? est(c.estado) + (c.publicado ? ' ' + tag('Publicado', 't-ok') : '') : tag('Abierto', 't-gr')}</div>
  ${c ? `<dl class="dl"><dt>Preparó</dt><dd>${esc(pname(c.preparado_por))} · ${fts(c.preparado_at)}</dd>${c.cerrado_por ? `<dt>Cerró</dt><dd>${esc(pname(c.cerrado_por))} · ${fts(c.cerrado_at)}</dd>` : ''}<dt>Sello</dt><dd><code class="sello">${esc(c.sello)}</code></dd></dl>` : ''}
  <div class="row no-print">
   ${!c || c.estado === 'preparado' ? '<button class="sec" data-a="pendientes">Revisar pendientes</button>' : ''}
   ${has('tesorero') && (!c || c.estado === 'preparado') ? '<button data-a="preparar">Preparar cierre</button>' : ''}
   ${has('aprobador') && c?.estado === 'preparado' && c.preparado_por !== me().id ? '<button data-a="cerrar">Cerrar el mes</button>' : ''}
   ${c?.estado === 'cerrado' && !c.publicado && has('aprobador', 'tesorero') ? '<button data-a="publicar">Publicar resumen a la congregación</button>' : ''}
   ${c ? '<button class="sec" data-a="ver-sello">Recalcular sello</button><button class="sec" data-a="imprimir">Imprimir o guardar PDF</button>' : ''}</div>
  ${c?.estado === 'preparado' && c.preparado_por === me().id ? '<p class="small mut">El cierre lo hace un aprobador distinto de quien lo preparó.</p>' : ''}</div>
  ${bloq ? `<h3>Pendientes del mes (${pend.length})</h3>${bloq.length ? `<div class="note">No se puede cerrar con ${bloq.length} pendiente(s) sin resolver ni justificar.</div>` : '<div class="note ok">No hay pendientes sin justificar.</div>'}
   ${tbl(['Tipo', 'Registro', 'Fecha', 'Detalle', '$Monto', 'Justificación'], pend.map(x => ({ cells: [esc(PEND[x.tipo] || x.tipo), x.entidad === 'movimiento' ? `<button class="lnk" data-a="m" data-id="mov:${esc(x.id)}">${fol('M', x.folio)}</button>` : x.entidad === 'conteo' ? `<button class="lnk" data-a="m" data-id="conteo:${esc(x.id)}">${fol('C', x.folio)}</button>` : esc(x.entidad), fdate(x.fecha), esc(x.detalle), x.monto != null ? clp(x.monto) : '',
     x.justificacion ? esc(x.justificacion) : (['sin_respaldo', 'sin_confirmacion'].includes(x.tipo) && has('tesorero') ? `<button class="lnk" data-a="m" data-id="justificar:${esc(x.id)}">Justificar</button>` : '')] })), 'Sin pendientes.')}` : ''}
  ${c ? `<h3>Resumen</h3>${resumenHTML(c.resumen)}${(c.pendientes || []).length ? `<h3>Pendientes justificados</h3>${tbl(['Tipo', 'Detalle', 'Justificación'], c.pendientes.map(x => ({ cells: [esc(PEND[x.tipo]), esc(x.detalle), esc(x.justificacion)] })))}` : ''}` : '<p class="mut">Al preparar el cierre se calcula el resumen por fondo y el sello del período.</p>'}
  <h3 class="no-print">Meses cerrados</h3><div class="no-print">${tbl(['Mes', 'Estado', 'Cerró', 'Sello'], S.cierres.map(x => ({ attrs: `class="clk" data-a="ir-cierre" data-id="${esc(x.periodo)}"`, cells: [fmes(x.periodo), est(x.estado) + (x.publicado ? ' ' + tag('Publicado', 't-ok') : ''), x.cerrado_por ? esc(pname(x.cerrado_por)) : '', `<code class="small">${esc(x.sello.slice(0, 16))}…</code>`] })), 'Ningún mes cerrado aún.')}</div>`;
};

/* ----- obligaciones ----- */
const saldoOblig = o => o.monto - S.cuotas.filter(c => c.obligacion_id === o.id && c.pagado >= c.monto).reduce((s, c) => s + +c.capital, 0) - S.movs.filter(m => m.obligacion_id === o.id && !m.cuota_id && cuenta(m)).reduce((s, m) => s + +m.monto, 0);
V.obligaciones = () => `<div class="row sp"><h2>Obligaciones</h2>${has('tesorero') ? '<button data-a="m" data-id="oblig-nueva">Agregar obligación</button>' : ''}</div>
  <p class="mut" style="margin-top:0">Hipoteca del templo, préstamo interno y otras deudas. Cada pago se registra contra su cuota y el saldo se calcula. La escritura pide pagar la hipoteca dentro de los primeros 5 días del mes.</p>
  ${S.obligs.length ? S.obligs.map(o => { const cs = S.cuotas.filter(c => c.obligacion_id === o.id), s = saldoOblig(o); return `<div class="card" style="margin-bottom:16px"><div class="row sp"><h3 style="margin:0">${esc(o.nombre)}</h3><div class="row">${has('tesorero') ? `<button class="sec" data-a="m" data-id="cuotas:${esc(o.id)}">Cargar calendario</button><button class="sec" data-a="m" data-id="adjuntar:obligacion:${esc(o.id)}">Adjuntar documento o certificado</button>` : ''}</div></div>
  <dl class="dl"><dt>Acreedor</dt><dd>${esc(o.acreedor)}${o.persona_id ? ' (' + esc(pname(o.persona_id)) + ')' : ''}</dd><dt>Documento</dt><dd>${esc(o.documento || '')}</dd><dt>Fondo</dt><dd>${esc(fname(o.fondo_id))}</dd><dt>Monto original</dt><dd>${clp(o.monto)}</dd><dt>Saldo calculado</dt><dd class="tot">${clp(s)}</dd></dl>
  <div class="bar" style="width:${Math.max(0, Math.min(100, (1 - s / o.monto) * 100))}%"></div>${atts(adjDe('obligacion', o.id))}
  ${tbl(['N°', 'Vence', '$Cuota', '$Capital', '$Pagado', 'Estado', ''], cs.map(c => ({ cells: [c.numero, fdate(c.vencimiento), clp(c.monto), clp(c.capital), clp(c.pagado), c.pagado >= c.monto ? tag('Pagada', 't-ok') : c.vencimiento < hoy() ? tag('Vencida', 't-pe') : c.vencimiento <= addDays(hoy(), 7) ? tag('Vence pronto', 't-pe') : tag('Pendiente', 't-gr'),
    c.pagado < c.monto && has('tesorero') ? `<button class="lnk" data-a="m" data-id="mov-nuevo:cuota:${esc(c.id)}">Registrar pago</button>` : ''] })), 'Sin calendario cargado.')}</div>`; }).join('') : '<div class="empty">Aún no hay obligaciones.</div>'}`;

/* ----- personas ----- */
V.personas = () => {
  const q = (S.f.pq || '').toLowerCase(), l = S.personas.filter(p => !q || [p.nombre, p.email, p.telefono, p.cargo].join(' ').toLowerCase().includes(q));
  return `<div class="row sp"><h2>Personas</h2>${has('admin', 'tesorero', 'receptor', 'secretario') ? '<button data-a="m" data-id="persona-nueva">Agregar persona</button>' : ''}</div>
  <p class="mut" style="margin-top:0">Hermanos, aportantes, beneficiarios y proveedores. Se registran con su consentimiento y solo con los datos necesarios. La marca de directorio o familiar exige el acuerdo en sus pagos e impide que aprueben su propio pago.</p>
  <input data-flt="pq" id="pq" value="${esc(S.f.pq || '')}" placeholder="Buscar persona" style="max-width:340px;margin-bottom:10px">
  ${tbl(['Nombre', 'Contacto', 'Marcas', 'Roles', ''], l.map(p => ({ attrs: `class="clk" data-a="m" data-id="persona:${esc(p.id)}"`, cells: [`<b>${esc(p.nombre)}</b>${p.cargo ? '<div class="small mut">' + esc(p.cargo) + '</div>' : ''}`, esc([p.email, p.telefono].filter(Boolean).join(' · ')),
    [p.tipo === 'entidad' && tag('Empresa o entidad', 't-gr'), p.directorio && tag('Directorio', 't-pe'), p.familiar_directorio && tag('Familiar de directorio', 't-pe'), p.anonimizado && tag('Datos retirados', 't-gr'), !p.activo && !p.anonimizado && tag('Inactiva', 't-gr')].filter(Boolean).join(' '),
    esc(p.roles.map(r => ROLES[r]).join(', ')) + (p.tope_aprobacion != null ? `<div class="small mut">Tope ${clp(p.tope_aprobacion)}</div>` : ''), veAportes() && S.compromisos.some(c => c.persona_id === p.id) ? tag('Compromiso templo', 't-ok') : ''] })), 'Sin personas.')}`;
};

/* ----- acuerdos ----- */
V.acuerdos = () => `<div class="row sp"><h2>Acuerdos</h2>${has('secretario', 'tesorero') ? '<button data-a="m" data-id="acuerdo-nuevo">Registrar acuerdo</button>' : ''}</div>
  <p class="mut" style="margin-top:0">Acuerdos del directorio o la asamblea que respaldan pagos y entregas habituales. Con el acuerdo cargado, una entrega solo necesita la confirmación de quien recibe.</p>
  ${tbl(['Fecha', 'Órgano', 'Acta', 'Materia', 'Vigencia', 'Movimientos', 'Acta adjunta'], S.acuerdos.map(a => ({ cells: [fdate(a.fecha), a.organo === 'asamblea' ? 'Asamblea' : 'Directorio', esc(a.numero || ''), esc(a.materia), a.vigente_hasta ? 'Hasta ' + fdate(a.vigente_hasta) : 'Indefinida', S.movs.filter(m => m.acuerdo_id === a.id).length, (adjDe('acuerdo', a.id).length ? tag('Sí', 't-ok') : tag('Falta', 't-pe')) + (has('secretario', 'tesorero') ? ` <button class="lnk" data-a="m" data-id="adjuntar:acuerdo:${esc(a.id)}">Adjuntar</button>` : '')] })), 'Aún no hay acuerdos.')}`;

/* ----- revisión ----- */
V.revision = () => {
  const ob = S.obs;
  return `<div class="row sp"><h2>Revisión</h2><div class="row">${has('revisor') ? '<button data-a="m" data-id="obs-nueva">Nueva observación</button>' : ''}<button class="sec" data-a="integridad">Verificar huellas</button><button class="sec" data-a="exportar">Exportar todo (Excel)</button><button class="sec" data-a="exportar-adj">Descargar adjuntos (zip)</button></div></div>
  <p class="mut" style="margin-top:0">La comisión revisora tiene acceso de lectura todo el año. Las observaciones quedan con estado, responsable e historial; nada se borra. La exportación trae todos los registros en un Excel para rehacer los saldos.</p>
  <div id="integ"></div>
  ${tbl(['Fecha', 'Sobre', 'Observación', 'Prioridad', 'Responsable', 'Estado', 'Respuestas'], ob.map(o => ({ attrs: `class="clk" data-a="m" data-id="obs:${esc(o.id)}"`, cells: [fdate(o.created_at), esc(o.entidad) + (o.referencia ? ' ' + esc(o.referencia) : ''), esc(o.texto), esc(o.prioridad), esc(o.responsable_id ? pname(o.responsable_id) : ''), est(o.estado), S.resp.filter(r => r.observacion_id === o.id).length] })), 'No hay observaciones.')}`;
};

/* ----- cartola ----- */
V.cartola = () => {
  const pend = S.cartola.filter(l => !l.movimiento_id && !l.ignorada);
  const sug = l => S.movs.filter(m => cuenta(m) && !m.conciliado && (m.custodia_id === l.custodia_id || m.custodia_destino_id === l.custodia_id) && (m.tipo === 'traspaso' ? (m.custodia_destino_id === l.custodia_id ? m.monto : -m.monto) : sign(m)) === +l.monto).map(m => ({ m, d: Math.abs((new Date(m.fecha) - new Date(l.fecha)) / 864e5) })).filter(x => x.d <= 10).sort((a, b) => a.d - b.d).slice(0, 3);
  return `<div class="row sp"><h2>Cartola y conciliación</h2><button data-a="m" data-id="cartola-imp">Importar cartola</button></div>
  <p class="mut" style="margin-top:0">Cuando exista una cuenta (de la iglesia o personal usada por tesorería), importa el archivo de movimientos del banco y crúzalo con lo registrado.</p>
  <h3>Líneas por conciliar (${pend.length})</h3>${tbl(['Cuenta', 'Fecha', 'Descripción', '$Monto', 'Sugerencia', ''], pend.map(l => ({ cells: [esc(cname(l.custodia_id)), fdate(l.fecha), esc(l.descripcion), sclp(l.monto), sug(l).map(x => `<button class="lnk" data-a="conc" data-id="${esc(x.m.id)}|${esc(l.id)}">${fol('M', x.m.folio)} ${esc(x.m.glosa.slice(0, 40))}</button>`).join('<br>') || '<span class="small mut">Sin coincidencias</span>', `<button class="lnk" data-a="m" data-id="ignorar:${esc(l.id)}">Ignorar</button>`] })), 'No hay líneas pendientes.')}
  <h3>Conciliadas</h3>${tbl(['Fecha', 'Descripción', '$Monto', 'Movimiento', ''], S.cartola.filter(l => l.movimiento_id).map(l => { const m = S.movs.find(x => x.id === l.movimiento_id); return { cells: [fdate(l.fecha), esc(l.descripcion), sclp(l.monto), m ? fol('M', m.folio) + ' ' + esc(m.glosa) : '', `<button class="lnk" data-a="desconc" data-id="${esc(l.id)}">Deshacer</button>`] }; }), 'Nada conciliado aún.')}`;
};

/* ----- bitácora ----- */
V.bitacora = () => `<div class="row sp"><h2>Bitácora</h2><div class="row"><button class="sec" data-a="integridad">Verificar huellas</button><button class="sec" data-a="bit-mas">Cargar más</button></div></div>
  <p class="mut" style="margin-top:0">Cada alta, cambio, aprobación, anulación, cierre, inicio de sesión y cambio de permisos, con autor, hora, valor anterior y valor nuevo. Cada registro está encadenado al anterior por su huella; nadie puede editarla ni borrarla.</p><div id="integ"></div>
  ${tbl(['N°', 'Hora', 'Quién', 'Acción', 'Tabla', 'Detalle'], S.log.map(b => ({ cells: [b.id, fts(b.ts), esc(b.persona_id ? pname(b.persona_id) : 'Sistema'), esc({ INSERT: 'Alta', UPDATE: 'Cambio', LOGIN: 'Inicio de sesión' }[b.accion] || b.accion), esc(b.tabla), `<details><summary class="small">${esc(resumenBit(b))}</summary><pre class="small">${esc(JSON.stringify(b.datos, null, 1))}</pre><div class="small mut">Huella ${esc(b.hash.slice(0, 16))}…</div></details>`] })), 'Cargando…')}`;
V.bitacora.after = () => { if (!S.log.length) cargarBitacora(); };
const resumenBit = b => b.accion === 'UPDATE' ? Object.keys(b.datos || {}).join(', ') : b.accion === 'LOGIN' ? (b.datos?.email || '') : (b.datos?.glosa || b.datos?.nombre || b.datos?.motivo || b.datos?.materia || b.datos?.periodo || b.registro || '');
async function cargarBitacora(mas) {
  const desde = mas && S.log.length ? S.log[S.log.length - 1].id : null;
  let q = sb.from('bitacora').select('*').order('id', { ascending: false }).limit(300);
  if (desde && q.lt) q = q.lt('id', desde);
  const { data, error } = await q; if (error) { toast(errMsg(error), true); return; }
  S.log = mas ? [...S.log, ...data.filter(x => !S.log.some(y => y.id === x.id))] : data; draw();
}

/* ----- configuración ----- */
V.config = () => {
  const c = S.cfg;
  return `<h2>Configuración</h2>
  ${has('admin') ? `<div class="card"><h3 style="margin-top:0">Datos generales</h3><form data-f="config"><div class="f2"><div><label>Nombre de la iglesia</label><input name="iglesia" value="${esc(c.iglesia)}" required></div><div><label>RUT de la iglesia</label><input name="rut" value="${esc(c.rut || '')}"></div>
  <div><label>Inicio del registro oficial</label><input type="date" name="fecha_inicio" value="${esc(c.fecha_inicio || '')}"></div><div><label>Días para registrar sin marca de tardío</label><input name="plazo" type="number" min="0" max="90" step="1" required inputmode="numeric" value="${esc(c.plazo_registro_dias)}"></div>
  <div><label>Egresos sin aprobación hasta</label><input name="tope" inputmode="numeric" value="${esc(c.tope_sin_aprobacion)}"></div><div><label>Días de gracia para el cierre</label><input name="gracia" type="number" min="0" max="60" step="1" required inputmode="numeric" value="${esc(c.dias_gracia_cierre)}"></div>
  <div><label>Dirección pública de la app</label><input name="url" type="url" pattern="https://.+" title="La dirección debe empezar con https://" inputmode="url" autocapitalize="none" spellcheck="false" value="${esc(c.url_publica || '')}" placeholder="https://..."></div></div>
  <label class="chk"><input type="checkbox" name="mfa" ${c.exigir_2fa ? 'checked' : ''}> Exigir segundo factor a quien registra o aprueba</label>
  <p class="small mut">Con tope 0, todo egreso necesita la aprobación de otra persona. Los topes por aprobador se fijan en su ficha. Estos valores los decide el directorio.</p><button>Guardar</button></form></div>
  <div class="card" style="margin-top:16px"><h3 style="margin-top:0">Revisión de seguridad</h3><p class="small mut">Lo que depende de la configuración de Supabase o de cada persona. Esta lista solo informa.</p><ul class="pasos" id="seg-box"><li class="mut">Revisando…</li></ul></div>` : ''}
  <div class="grid" style="margin-top:16px"><div class="card"><div class="row sp"><h3 style="margin:0">Custodias</h3><button class="sec" data-a="m" data-id="custodia">Agregar</button></div>${tbl(['Nombre', 'Tipo', 'Responsable', ''], S.custodias.map(x => ({ cells: [esc(x.nombre) + (x.activo ? '' : ' ' + tag('Inactiva', 't-gr')), esc(CUSTODIA_T[x.tipo]), esc(x.responsable_id ? pname(x.responsable_id) : ''), `<button class="lnk" data-a="m" data-id="custodia:${x.id}">Editar</button>`] })), 'Sin custodias.')}</div>
  <div class="card"><div class="row sp"><h3 style="margin:0">Fondos</h3>${has('admin') ? '<button class="sec" data-a="m" data-id="fondo">Agregar</button>' : ''}</div>${tbl(['Fondo', 'Secretario registra', ''], S.fondos.map(f => ({ cells: [esc(f.nombre) + (f.activo ? '' : ' ' + tag('Inactivo', 't-gr')), f.permite_secretario ? 'Sí' : 'No', has('admin') ? `<button class="lnk" data-a="m" data-id="fondo:${f.id}">Editar</button>` : ''] })))}</div></div>
  <div class="card" style="margin-top:16px"><div class="row sp"><h3 style="margin:0">Categorías</h3><button class="sec" data-a="m" data-id="categoria">Agregar</button></div>${tbl(['Tipo', 'Nombre', 'Marcas', ''], S.cats.filter(x => x.clave !== 'saldo_apertura').map(x => ({ cells: [TIPOS[x.tipo], esc(x.nombre) + (x.activo ? '' : ' ' + tag('Inactiva', 't-gr')), [x.entrega && tag('Entrega con destinatario', 't-pe'), x.posible_renta && tag('Posible renta', 't-pe')].filter(Boolean).join(' '), `<button class="lnk" data-a="m" data-id="categoria:${x.id}">Editar</button>`] })))}</div>
  ${has('tesorero') ? `<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Carga inicial</h3>${c.historia_cerrada ? '<p>La carga histórica está cerrada.</p>' : `<p class="small mut">Antes del inicio del registro oficial: primero el saldo de apertura de cada fondo, con fecha anterior a su historia, y después la historia de la planilla de auditoría, que queda marcada como importada y sin edición. La cierra un aprobador distinto de quien la cargó, desde Por aprobar.</p>
   <div class="row"><button class="sec" data-a="m" data-id="apertura">Cargar saldo de apertura</button><button class="sec" data-a="m" data-id="historia">Importar historia (CSV o Excel)</button>${has('aprobador') ? '<button class="warn" data-a="cerrar-historia">Cerrar carga histórica</button>' : ''}</div>`}
   <p class="small">${S.movs.filter(m => m.origen === 'apertura').length} saldos de apertura · ${S.movs.filter(m => m.origen === 'importado').length} movimientos importados</p></div>` : ''}`;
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
  ${!d ? `<p class="mut" role="status">${b?.err ? esc(b.err) : 'Calculando…'}</p>` : `
  <div class="only-print"><img src="marca/logo-horizontal-negro.png" alt="" width="180" height="58"><p class="h-imp">${esc(d.iglesia || '')}${d.rut ? ' · RUT ' + esc(d.rut) : ''} · Balance de tesorería ${d.anio}</p></div>
  <p class="small mut">Del ${fdate(d.desde)} al ${fdate(d.hasta)} · calculado el ${fts(d.generado_at)}</p>
  <div class="grid">${d.fondos.map(f => `<div class="card"><h3 style="margin-top:0">${esc(f.fondo)}</h3><dl class="dl"><dt>Saldo inicial</dt><dd>${sclp(f.inicial)}</dd><dt>Entradas</dt><dd style="color:var(--ok)">+${clp(f.entradas)}</dd><dt>Salidas</dt><dd style="color:var(--alerta)">−${clp(f.salidas)}</dd><dt>Saldo final</dt><dd class="tot">${sclp(f.final)}</dd></dl>
    ${f.conceptos.length ? tbl(['Concepto', '$Registros', '$Total'], f.conceptos.map(x => ({ cells: [esc(x.concepto), x.registros, `<span style="color:${x.total < 0 ? 'var(--alerta)' : 'var(--ok)'}">${sclp(x.total)}</span>`] }))) : '<p class="small mut">Sin movimientos en el año.</p>'}</div>`).join('')}</div>
  <h3>Dónde está el dinero al cierre</h3>${tbl(['Custodia', 'Tipo', '$Saldo'], d.custodias.map(x => ({ cells: [esc(x.custodia), esc(CUSTODIA_T[x.tipo] || x.tipo), sclp(x.final)] })), 'No hay custodias registradas.')}
  ${d.obligaciones.length ? `<h3>Deudas</h3>${tbl(['Obligación', '$Monto original', '$Pagado en el año', '$Saldo actual'], d.obligaciones.map(o => ({ cells: [esc(o.nombre), clp(o.monto), clp(o.pagado_en_el_anio), clp(o.saldo)] })))}` : ''}
  <h3>Control del año</h3><ul class="pasos">${li(c.meses_cerrados >= terminados, `${c.meses_cerrados} de ${terminados} meses terminados están cerrados`)}${li(!c.sin_comprobante, `${c.sin_comprobante} movimiento(s) sin comprobante, de ${c.movimientos}`)}${li(!c.por_aprobar, `${c.por_aprobar} movimiento(s) por aprobar`)}${li(!c.observaciones_abiertas, `${c.observaciones_abiertas} observación(es) de la comisión sin aclarar`)}<li><span class="mut">Dato</span><span>${c.anulados} movimiento(s) anulados en el año (no suman)</span></li></ul>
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
    li(!sinUsuario, sinUsuario ? `${sinUsuario} persona(s) con rol todavía no entran por primera vez` : 'Todas las personas con rol ya entraron con su usuario', sinUsuario ? 'La cuenta se vincula por el correo en el primer ingreso. Crea sus usuarios en Supabase y pídeles entrar pronto.' : ''),
    li(!S.esquemaAtras, S.esquemaAtras ? 'La base de datos está en una versión anterior a la app' : 'La base de datos está en la versión que la app necesita', S.esquemaAtras ? 'Vuelve a ejecutar supabase/schema.sql en el editor SQL de Supabase.' : ''),
    li(null, `La sesión se cierra sola tras ${INACTIVIDAD_MIN} minutos sin uso`, '', 'Dato')
  ].join('');
};

/* ----- mi cuenta ----- */
V.cuenta = () => `<h2>Mi cuenta</h2><div class="grid"><div class="card"><h3 style="margin-top:0">Contraseña</h3><form data-f="newpass"><label for="np2">Contraseña nueva</label><input id="np2" name="p" type="password" minlength="10" maxlength="72" required autocomplete="new-password" aria-describedby="np2-ay"><p class="small mut" id="np2-ay">Al menos 10 caracteres. Una frase de varias palabras es más segura y más fácil de recordar.</p><button style="margin-top:12px">Cambiar contraseña</button></form></div>
  <div class="card"><h3 style="margin-top:0">Segundo factor</h3><div id="mfa-box"><p class="mut">Cargando…</p></div></div></div>`;
V.cuenta.after = async () => {
  const box = $('#mfa-box'); if (!box || box.dataset.ok) return; box.dataset.ok = 1;
  try {
    const { data } = await sb.auth.mfa.listFactors(); const v = (data?.totp || []).filter(f => f.status === 'verified');
    box.innerHTML = v.length ? `<p>${tag('Activo', 't-ok')} Tu cuenta pide un código de tu aplicación de autenticación al entrar.</p>` : `<p>Quienes registran o aprueban deben activar un segundo factor. Usa una aplicación como Google Authenticator o Microsoft Authenticator.</p><button data-a="mfa-enroll">Activar segundo factor</button>`;
  } catch (e) { box.innerHTML = `<p class="mut">${esc(errMsg(e))}</p>`; }
};

/* ----- aportante ----- */
V.mios = () => {
  const ec = S.ec; if (!ec) return '<p class="mut">Cargando…</p>';
  return `<h2>Mis aportes</h2><p class="mut" style="margin-top:0">${esc(ec.persona)} · solo tú y tesorería ven esta información.</p>
  ${(S.entregas || []).length ? `<div class="note"><b>Tesorería registró una entrega a tu nombre.</b> Confirma solo si ya recibiste el dinero.${S.entregas.map(x => `<div class="row sp" style="margin-top:8px"><span>${fdate(x.fecha)} · ${esc(x.glosa)} · <b>${clp(x.monto)}</b></span><button data-a="entrega-usuario" data-id="${esc(x.id)}">Confirmo que lo recibí</button></div>`).join('')}</div>` : ''}
  <h3>Compromisos</h3>${tbl(['Fondo', 'Tu compromiso', 'Desde', '$Lo que has aportado'], (ec.compromisos || []).map(c => ({ cells: [esc(c.fondo), clp(c.cuota) + ' ' + esc(PERIODIC[c.periodicidad].toLowerCase()), fdate(c.inicio), clp(c.pagado)] })), 'No tienes compromisos registrados.')}
  <p class="small mut">Gracias por tu aporte. Si ves algún dato que no calza, avísale a tesorería.</p>
  <h3>Recibos</h3>${tbl(['Folio', 'Fecha', 'Concepto', 'Medio', 'Estado', '$Monto', ''], (ec.recibos || []).map(r => ({ cells: [fol('R', r.folio), fdate(r.fecha), r.clase === 'cuota' ? 'Cuota ' + esc(r.periodo ? fmes(r.periodo) : '') : 'Aporte', esc(MEDIOS[r.medio]), est(r.estado), clp(r.monto), `<a href="#v=${esc(r.codigo)}">Verificar</a>`] })), 'Aún no tienes recibos.')}`;
};

/* =========================== modales =========================== */
const MODALS = {};
const sel = (name, o, v, blank, req) => `<select name="${name}" ${req ? 'required' : ''}>${opts(o, v, blank)}</select>`;
const personasOpts = (filtro = () => true) => S.personas.filter(p => p.activo && !p.anonimizado && filtro(p)).map(p => [p.id, p.nombre + (p.cargo ? ' · ' + p.cargo : '')]);
const custOpts = (tipos) => S.custodias.filter(c => c.activo && (!tipos || tipos.includes(c.tipo))).map(c => [c.id, c.nombre]);
const acuOpts = fecha => S.acuerdos.filter(a => (!fecha || (a.fecha <= fecha && (!a.vigente_hasta || a.vigente_hasta >= fecha)))).map(a => [a.id, acuTxt(a).slice(0, 90)]);

MODALS['mov-nuevo'] = (arg, m) => {
  const [k, id] = (arg || '').split(':'); const cu = k === 'cuota' ? S.cuotas.find(c => c.id === id) : null; const ob = cu ? S.obligs.find(o => o.id === cu.obligacion_id) : null;
  const orig = k === 'corrige' || k === 'ajuste' ? S.movs.find(x => x.id === id) : null;
  const tipo = m.tipo || (k === 'ajuste' ? 'ajuste' : orig ? orig.tipo : cu ? 'egreso' : 'egreso');
  const fondos = S.fondos.filter(f => f.activo && (has('tesorero') || f.permite_secretario));
  const fondo = m.fondo ?? (orig ? orig.fondo_id : ob ? ob.fondo_id : fondos[0]?.id);
  const cats = S.cats.filter(c => c.activo && c.tipo === (tipo === 'ingreso' ? 'ingreso' : 'egreso') && c.clave !== 'saldo_apertura');
  const catDef = orig?.categoria_id ?? (cu ? S.cats.find(c => c.clave === (ob.tipo === 'hipoteca' ? 'cuota_hipoteca' : 'abono_prestamo'))?.id : '');
  m.form = true;
  return `<h2>${k === 'ajuste' ? 'Ajuste a un mes cerrado' : orig ? 'Registrar de nuevo (corrección)' : cu ? 'Pago de cuota' : 'Registrar movimiento'}</h2>
  ${orig ? `<div class="note">${k === 'ajuste' ? 'El original está en un mes cerrado: el ajuste se fecha en el mes abierto y apunta al original.' : 'El nuevo registro apunta al movimiento anulado.'} Original: ${fol('M', orig.folio)} · ${fdate(orig.fecha)} · ${esc(orig.glosa)} · ${clp(orig.monto)}</div>` : ''}
  ${cu ? `<div class="note ok">${esc(ob.nombre)} · cuota ${cu.numero} · vence ${fdate(cu.vencimiento)} · ${clp(cu.monto)}</div>` : ''}
  <form data-f="mov" data-id="${esc(arg || '')}">
  ${orig || cu ? `<input type="hidden" name="tipo" value="${tipo}">` : `<fieldset class="fs0"><legend>Tipo</legend><div class="seg">${Object.entries(TIPOS).filter(([t]) => t !== 'ajuste').map(([t, n]) => `<label class="chk"><input type="radio" name="tipo" value="${t}" ${t === tipo ? 'checked' : ''} data-dyn="tipo"> ${n}</label>`).join('')}</div></fieldset>`}
  <div class="f2"><div><label>Fondo</label>${sel('fondo', fondos.map(f => [f.id, f.nombre]), fondo, null, true)}</div>
  ${tipo === 'traspaso' ? `<div><label>Fondo de destino</label>${sel('fondo_destino', S.fondos.filter(f => f.activo).map(f => [f.id, f.nombre]), fondo)}</div>` : `<div><label>Categoría</label>${sel('categoria', cats.map(c => [c.id, c.nombre]), catDef, tipo === 'ajuste' ? 'Sin categoría' : 'Elige…', tipo !== 'ajuste')}</div>`}
  <div><label>Monto</label><input name="monto" inputmode="numeric" required value="${orig && k !== 'ajuste' ? orig.monto : cu ? cu.monto - cu.pagado : ''}"></div>
  <div><label>Fecha del hecho</label><input type="date" name="fecha" required value="${hoy()}" max="${hoy()}"></div>
  <div><label>Medio de pago</label>${sel('medio', MEDIOS, orig?.medio || 'efectivo')}</div>
  <div><label>${tipo === 'ingreso' ? 'Dónde quedó el dinero' : 'Desde dónde salió'}</label>${sel('custodia', custOpts(), orig?.custodia_id, 'Elige…', true)}</div>
  ${tipo === 'traspaso' ? `<div><label>Custodia de destino</label>${sel('custodia_destino', custOpts(), '', 'La misma')}</div>` : ''}
  ${tipo === 'ajuste' ? `<div><label>El ajuste</label>${sel('signo', { '-1': 'Resta al saldo', '1': 'Suma al saldo' }, '-1')}</div>` : ''}
  ${tipo !== 'traspaso' ? `<div><label>${tipo === 'ingreso' ? 'Quién paga (opcional)' : 'Beneficiario'}</label>${sel('persona', personasOpts(), orig?.persona_id || ob?.persona_id || '', 'Ninguno')}</div>` : ''}
  ${tipo === 'egreso' || tipo === 'ajuste' ? `<div><label>Acuerdo que lo respalda</label>${sel('acuerdo', acuOpts(), orig?.acuerdo_id || '', 'Ninguno')}</div>` : ''}</div>
  <p class="small mut" id="aviso-persona"></p>
  <label>Glosa</label><input name="glosa" required minlength="3" value="${esc(orig ? (k === 'ajuste' ? 'Ajuste a ' + fol('M', orig.folio) + ': ' : '') + orig.glosa : cu ? `Cuota ${cu.numero} ${ob.nombre}` : '')}" placeholder="Qué se pagó o recibió">
  ${tipo === 'ingreso' || tipo === 'egreso' ? fileIn(tipo === 'egreso' ? 'boleta' : 'comprobante_transferencia') : ''}
  <p class="small mut">La fecha de registro la pone el servidor. ${tipo === 'egreso' ? 'Si supera el tope, el pago es a un integrante del directorio o familiar, o a ti mismo, queda por aprobar por otra persona.' : tipo === 'traspaso' ? 'Un traspaso entre fondos necesita aprobación.' : tipo === 'ajuste' ? 'El ajuste necesita aprobación de otra persona.' : ''}</p>
  <button style="margin-top:10px">Registrar</button></form>`;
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
   ${m.estado === 'por_aprobar' && has('aprobador') && m.created_by !== me().id ? `<button data-a="aprobar" data-id="${esc(m.id)}">Aprobar</button><button class="sec" data-a="m" data-id="rechazar:${esc(m.id)}">Rechazar</button>` : ''}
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

MODALS['recibo-nuevo'] = (_, m) => {
  m.form = true; const pid = m.persona || '', comps = S.compromisos.filter(c => c.persona_id === pid && c.activo), clase = m.clase || (comps.length ? 'cuota' : 'aporte'), cp = comps.find(c => c.id === m.compromiso) || comps[0];
  const ultC = localStorage.getItem('tes-ult-custodia') || '', custR = custOpts().some(([id]) => String(id) === ultC) ? ultC : '';
  return `<h2>Emitir recibo · fondo del templo</h2><form data-f="recibo"><label for="rb-q">Buscar persona por nombre</label><input id="rb-q" data-pfil="persona" placeholder="Escribe parte del nombre" autocomplete="off"><label>Persona</label>${sel('persona', personasOpts(p => p.tipo === 'persona' && p.consentimiento), pid, 'Elige…', true).replace('<select', '<select data-dyn="persona"')}
  <p class="small mut">Solo aparecen personas con consentimiento registrado. <button class="lnk" type="button" data-a="m" data-id="persona-nueva">Agregar persona</button></p>
  <div class="f2"><div><label>Concepto</label><select name="clase" data-dyn="clase">${opts({ cuota: 'Cuota del compromiso', aporte: 'Aporte voluntario' }, clase)}</select></div>
  ${clase === 'cuota' ? `<div><label>Compromiso</label>${sel('compromiso', comps.map(c => [c.id, `${clp(c.cuota)} ${PERIODIC[c.periodicidad].toLowerCase()} desde ${fdate(c.inicio)}`]), cp?.id, comps.length ? null : 'Sin compromisos', true)}</div><div><label>Mes de la cuota</label><input type="month" name="periodo" value="${hoy().slice(0, 7)}" required></div>` : ''}
  <div><label>Monto</label><input name="monto" inputmode="numeric" required value="${clase === 'cuota' && cp ? cp.cuota : ''}"></div><div><label>Medio de pago</label><select name="medio" data-dyn="medio">${opts(MEDIOS, m.medio || 'efectivo')}</select></div>
  <div><label>Dónde queda el dinero</label>${sel('custodia', custOpts(), custR, 'Elige…', true)}</div><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}" max="${hoy()}"></div></div>
  ${(m.medio || 'efectivo') !== 'efectivo' ? fileIn('comprobante_transferencia', false) : ''}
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
const verUrl = cod => (S.cfg.url_publica || (location.origin + location.pathname)).replace(/#.*$/, '').replace(/\/?$/, '/') + '#v=' + cod;

MODALS['anular'] = (arg, m) => { const [ent, id] = arg.split(':'); m.form = true; return `<h2>Pedir anulación</h2><p>La anulación la aprueba otra persona (un aprobador). El registro queda visible, marcado como anulado.</p><form data-f="anular" data-id="${esc(arg)}"><label>Motivo</label><textarea name="motivo" required minlength="5"></textarea><button class="warn" style="margin-top:10px">Enviar solicitud</button></form>`; };
MODALS['anul-no'] = (id, m) => { m.form = true; return `<h2>Rechazar anulación</h2><form data-f="anul-no" data-id="${esc(id)}"><label>Motivo del rechazo</label><textarea name="nota" required minlength="5"></textarea><button style="margin-top:10px">Rechazar</button></form>`; };
MODALS['rechazar'] = (id, m) => { m.form = true; return `<h2>Rechazar movimiento</h2><form data-f="rechazar" data-id="${esc(id)}"><label>Motivo</label><textarea name="nota" required minlength="5"></textarea><button style="margin-top:10px">Rechazar</button></form>`; };
MODALS['justificar'] = (id, m) => { m.form = true; return `<h2>Justificar pendiente</h2><p class="small mut">La justificación queda en el cierre del mes, a la vista de la comisión revisora.</p><form data-f="justificar" data-id="${esc(id)}"><label>Justificación</label><textarea name="t" required minlength="10"></textarea><button style="margin-top:10px">Guardar</button></form>`; };
MODALS['asignar-acuerdo'] = (id, m) => { const mv = S.movs.find(x => x.id === id); m.form = true; return `<h2>Asignar acuerdo</h2><form data-f="asignar-acuerdo" data-id="${esc(id)}"><label>Acuerdo vigente</label>${sel('acuerdo', acuOpts(mv.fecha), '', 'Elige…', true)}<button style="margin-top:10px">Asignar</button></form>`; };
MODALS['adjuntar'] = (arg, m) => { const [ent, id] = arg.split(':'); m.form = true; return `<h2>Adjuntar</h2><p class="small mut">Los adjuntos no se reemplazan: si hay un error, se agrega otro. Se guarda la huella digital del archivo y la hora de carga.</p><form data-f="adjuntar" data-id="${esc(arg)}">${fileIn(ent === 'acuerdo' ? 'acta' : ent === 'obligacion' ? 'certificado' : ent === 'conteo' || ent === 'recibo' ? 'comprobante_transferencia' : 'boleta')}<button style="margin-top:10px">Subir</button></form>`; };
MODALS['entrega-foto'] = (id, m) => { m.form = true; return `<h2>Foto del recibo firmado</h2><form data-f="entrega-foto" data-id="${esc(id)}">${fileIn('recibo_firmado', false)}<label>Nota (por ejemplo, si lo llevó otra persona)</label><input name="nota"><button style="margin-top:10px">Confirmar entrega</button></form>`; };
MODALS['firma'] = (id, m) => { m.form = true; const mv = S.movs.find(x => x.id === id); return `<h2>Firma de quien recibe</h2><p>${esc(mv.persona)} recibe ${clp(mv.monto)}: ${esc(mv.glosa)}</p><canvas id="firma" width="640" height="240" class="firma"></canvas><div class="row" style="margin-top:8px"><button class="sec" type="button" data-a="firma-borrar">Borrar</button><button type="button" data-a="firma-ok" data-id="${esc(id)}">Confirmar entrega</button></div>`; };

MODALS['persona-nueva'] = (_, m) => personaForm(null, m);
MODALS['persona'] = (id, m) => {
  const p = S.personas.find(x => x.id === id); if (!p) return null;
  if (m.editar) return personaForm(p, m);
  const comps = S.compromisos.filter(c => c.persona_id === p.id);
  return `<h2>${esc(p.nombre)}</h2><div class="row">${p.directorio ? tag('Integra el directorio', 't-pe') : ''}${p.familiar_directorio ? tag('Familiar de directorio', 't-pe') : ''}${p.anonimizado ? tag('Datos retirados', 't-gr') : ''}</div>
  <dl class="dl"><dt>Tipo</dt><dd>${p.tipo === 'entidad' ? 'Empresa o entidad' : 'Persona'}</dd><dt>Correo</dt><dd>${esc(p.email || '')}</dd><dt>Teléfono</dt><dd>${esc(p.telefono || '')}</dd>${p.rut ? `<dt>RUT</dt><dd>${esc(p.rut)}</dd>` : ''}<dt>Cargo</dt><dd>${esc(p.cargo || '')}</dd>
  ${p.familia_id ? `<dt>Grupo familiar de</dt><dd>${esc(pname(p.familia_id))}</dd>` : ''}${S.personas.filter(x => x.familia_id === p.id).length ? `<dt>Familiares</dt><dd>${S.personas.filter(x => x.familia_id === p.id).map(x => esc(x.nombre)).join(', ')}</dd>` : ''}
  <dt>Consentimiento</dt><dd>${p.consentimiento ? fdate(p.consentimiento_fecha) + (p.consentimiento_medio ? ' · ' + esc(p.consentimiento_medio) : '') : (p.tipo === 'entidad' ? 'No aplica' : esc(p.consentimiento_medio || 'No'))}</dd>
  <dt>Roles</dt><dd>${esc(p.roles.map(r => ROLES[r]).join(', ') || 'Sin acceso')}${p.tope_aprobacion != null ? ' · tope ' + clp(p.tope_aprobacion) : ''}</dd><dt>Usuario</dt><dd>${p.user_id ? 'Vinculado' : 'Sin usuario'}</dd></dl>
  ${veAportes() && p.tipo === 'persona' ? `<h3>Compromisos con el fondo del templo</h3>${tbl(['$Cuota', 'Periodicidad', 'Desde', 'Hasta', ''], comps.map(c => ({ cells: [clp(c.cuota), PERIODIC[c.periodicidad], fdate(c.inicio), c.fin ? fdate(c.fin) : '', c.activo && has('tesorero', 'receptor') ? `<button class="lnk" data-a="comp-fin" data-id="${esc(c.id)}">Terminar</button>` : tag('Terminado', 't-gr')] })), 'Sin compromisos.')}
   <div class="row" style="margin-top:8px">${has('tesorero', 'receptor') && p.consentimiento ? `<button class="sec" data-a="m" data-id="compromiso:${esc(p.id)}">Agregar compromiso</button>` : ''}<button class="sec" data-a="estado-cuenta" data-id="${esc(p.id)}">Estado de cuenta</button></div><div id="ec"></div>` : ''}
  <div class="row no-print" style="margin-top:16px">${!p.anonimizado && has('admin', 'tesorero', 'receptor', 'secretario') ? `<button class="sec" data-a="persona-editar" data-id="${esc(p.id)}">Editar ficha</button>` : ''}${!p.anonimizado && has('admin') ? `<button class="sec" data-a="m" data-id="roles:${esc(p.id)}">Roles y acceso</button>` : ''}${!p.anonimizado && has('admin', 'tesorero') ? `<button class="warn" data-a="m" data-id="anonimizar:${esc(p.id)}">Retirar datos</button>` : ''}</div>`;
};
function personaForm(p, m) {
  m.form = true; const t = m.tipoP || p?.tipo || 'persona';
  return `<h2>${p ? 'Editar ficha' : 'Agregar persona'}</h2><form data-f="persona" data-id="${esc(p?.id || '')}">
  <div class="f2"><div><label>Tipo</label><select name="tipo" data-dyn="tipoP">${opts({ persona: 'Persona', entidad: 'Empresa o entidad' }, t)}</select></div><div><label>Nombre</label><input name="nombre" required value="${esc(p?.nombre || '')}"></div>
  <div><label>Correo (necesario si tendrá usuario)</label><input type="email" name="email" value="${esc(p?.email || '')}"></div><div><label>Teléfono</label><input name="telefono" inputmode="tel" value="${esc(p?.telefono || '')}" placeholder="9 1234 5678"></div>
  <div><label>Cargo</label><input name="cargo" value="${esc(p?.cargo || '')}"></div><div><label>RUT (solo si un trámite lo exige)</label><input name="rut" value="${esc(p?.rut || '')}"></div></div>
  ${t === 'persona' ? `<label class="chk"><input type="checkbox" name="directorio" ${p?.directorio ? 'checked' : ''}> Integra el directorio</label><label class="chk"><input type="checkbox" name="familiar" ${p?.familiar_directorio ? 'checked' : ''}> Es familiar directo de alguien del directorio</label>
  <label>Grupo familiar (misma familia que)</label>${sel('familia', personasOpts(x => x.tipo === 'persona' && x.id !== p?.id), p?.familia_id || '', 'Ninguno')}
  <fieldset class="fs"><legend>Consentimiento (Ley 19.628)</legend><label class="chk"><input type="checkbox" name="consent" ${p?.consentimiento ? 'checked' : ''} required> La persona autorizó registrar sus datos y aportes</label><div class="f2"><div><label>Fecha</label><input type="date" name="consent_fecha" value="${esc(p?.consentimiento_fecha || hoy())}"></div><div><label>Cómo lo dio</label><input name="consent_medio" value="${esc(p?.consentimiento_medio || '')}" placeholder="Formulario firmado, correo…"></div></div></fieldset>` : ''}
  ${p ? `<label class="chk"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> Activa</label>` : ''}<button style="margin-top:12px">Guardar</button></form>`;
}
MODALS['roles'] = (id, m) => { const p = S.personas.find(x => x.id === id), yo = p.id === me()?.id; m.form = true; return `<h2>Roles de ${esc(p.nombre)}</h2><p class="small mut">Para entrar, la persona debe tener una cuenta creada con su correo (${esc(p.email || 'sin correo')}). Los cambios de permisos quedan en la bitácora.</p>${yo ? '<div class="note">Son tus propios roles: puedes quitarte roles, pero no agregártelos ni subir tu tope. Eso lo hace otro administrador.</div>' : ''}<form data-f="roles" data-id="${esc(id)}"><fieldset class="fs0"><legend>Roles</legend>${Object.entries(ROLES).map(([k, n]) => `<label class="chk"><input type="checkbox" name="r" value="${k}" ${p.roles.includes(k) ? 'checked' : yo ? 'disabled' : ''}> ${n}</label>`).join('')}</fieldset><label for="rt">Tope de aprobación (vacío = sin tope)</label><input id="rt" name="tope" inputmode="numeric" value="${p.tope_aprobacion ?? ''}" ${yo ? 'readonly' : ''}><button style="margin-top:12px">Guardar</button></form>`; };
MODALS['anonimizar'] = (id, m) => { m.form = true; return `<h2>Retirar datos de la persona</h2><p>Atiende la solicitud de retirar sus datos sin romper la regla de no borrar: los montos quedan en el libro y se elimina el vínculo con la persona (nombre, contacto y RUT). No se puede deshacer.</p><form data-f="anonimizar" data-id="${esc(id)}"><label>Motivo y fecha de la solicitud</label><textarea name="motivo" required minlength="5"></textarea><button class="warn" style="margin-top:10px">Retirar datos</button></form>`; };
MODALS['compromiso'] = (pid, m) => { m.form = true; return `<h2>Compromiso con el fondo del templo</h2><p>${esc(pname(pid))}</p><form data-f="compromiso" data-id="${esc(pid)}"><div class="f2"><div><label>Cuota pactada</label><input name="cuota" inputmode="numeric" required></div><div><label>Periodicidad</label>${sel('periodicidad', PERIODIC, 'mensual')}</div><div><label>Desde</label><input type="date" name="inicio" value="${hoy().slice(0, 8)}01" required></div><div><label>Hasta (opcional)</label><input type="date" name="fin"></div></div><button style="margin-top:10px">Guardar</button></form>`; };

MODALS['acuerdo-nuevo'] = (_, m) => { m.form = true; return `<h2>Registrar acuerdo</h2><form data-f="acuerdo"><div class="f2"><div><label>Fecha</label><input type="date" name="fecha" required max="${hoy()}"></div><div><label>Órgano</label>${sel('organo', { directorio: 'Directorio', asamblea: 'Asamblea' }, 'directorio')}</div><div><label>Acta o número</label><input name="numero"></div><div><label>Vigente hasta (opcional)</label><input type="date" name="hasta"></div></div><label>Materia</label><textarea name="materia" required minlength="5" placeholder="Por ejemplo: la ofrenda del primer domingo de cada mes se entrega al pastor."></textarea>${fileIn('acta', false)}<button style="margin-top:10px">Guardar</button></form>`; };
MODALS['oblig-nueva'] = (_, m) => { m.form = true; return `<h2>Agregar obligación</h2><form data-f="oblig"><div class="f2"><div><label>Tipo</label>${sel('tipo', { hipoteca: 'Hipoteca', prestamo: 'Préstamo', otra: 'Otra' }, 'hipoteca')}</div><div><label>Nombre público</label><input name="nombre" required placeholder="Hipoteca del templo"></div><div><label>Acreedor</label><input name="acreedor" required></div><div><label>Acreedor es una persona de la lista (préstamo interno)</label>${sel('persona', personasOpts(), '', 'No')}</div><div><label>Documento que la origina</label><input name="documento" placeholder="Escritura, pagaré…"></div><div><label>Fondo</label>${sel('fondo', S.fondos.map(f => [f.id, f.nombre]), S.fondos.find(f => f.clave === 'templo')?.id)}</div><div><label>Monto adeudado</label><input name="monto" inputmode="numeric" required></div><div><label>Desde</label><input type="date" name="inicio" required></div><div><label>Día de pago</label><input name="dia" inputmode="numeric" value="5"></div></div><button style="margin-top:10px">Guardar</button></form>`; };
MODALS['cuotas'] = (id, m) => { m.form = true; return `<h2>Calendario de cuotas</h2><p class="small mut">Pega la tabla de desarrollo (una cuota por línea: número; vencimiento DD-MM-AAAA; monto; capital) o genera cuotas iguales. Las cuotas cargadas no se editan.</p><form data-f="cuotas" data-id="${esc(id)}"><label>Tabla pegada</label><textarea name="tabla" placeholder="1;05-01-2027;350000;210000"></textarea><p class="small mut">O genera cuotas iguales:</p><div class="f2"><div><label>Cantidad</label><input name="n" inputmode="numeric"></div><div><label>Primer vencimiento</label><input type="date" name="primero"></div><div><label>Monto de cada cuota</label><input name="monto" inputmode="numeric"></div><div><label>Capital de cada cuota</label><input name="capital" inputmode="numeric" placeholder="Igual al monto"></div></div><button style="margin-top:10px">Cargar</button></form>`; };
MODALS['arqueo-nuevo'] = (_, m) => { m.form = true; const c = m.cust; return `<h2>Registrar arqueo</h2><p class="small mut">Cuenta el efectivo (o anota el saldo de la cuenta) junto a otra persona. Ella confirma desde su usuario.</p><form data-f="arqueo"><div class="f2"><div><label>Custodia</label><select name="custodia" data-dyn="cust" required>${opts(custOpts(), c, 'Elige…')}</select></div><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}" max="${hoy()}"></div><div><label>Monto contado</label><input name="contado" inputmode="numeric" required></div></div>${c ? `<p>Saldo calculado al día de hoy: <b>${sclp(saldo(a => a.cust === +c, hoy()))}</b></p>` : ''}<label>Nota</label><input name="nota"><button style="margin-top:10px">Registrar</button></form>`; };
MODALS['suma'] = arg => {
  const [f, c] = arg.split(':'), fid = f ? +f : null, cid = c ? +c : null, h = S.saldoF;
  const l = asientos().filter(a => (fid == null || a.fondo === fid) && (cid == null || a.cust === cid) && a.m.fecha <= h).sort((a, b) => a.m.fecha.localeCompare(b.m.fecha) || a.m.folio - b.m.folio);
  let acc = 0; const rows = l.map(a => { acc += a.imp; return { attrs: `class="clk" data-a="m" data-id="mov:${esc(a.m.id)}"`, cells: [fol('M', a.m.folio), fdate(a.m.fecha), esc(a.m.categoria || TIPOS[a.m.tipo]) + `<div class="small mut">${esc(a.m.glosa)}</div>`, a.m.con_respaldo || !['ingreso', 'egreso'].includes(a.m.tipo) ? '' : tag('Sin comprobante', 't-pe'), sclp(a.imp), sclp(acc)] }; });
  return `<h2>${fid ? esc(fname(fid)) : 'Todos los fondos'} · ${cid ? esc(cname(cid)) : 'todas las custodias'}</h2><p class="mut">Saldo al ${fdate(h)}: <b>${sclp(acc)}</b> = suma de ${l.length} movimientos. Toca uno para ver su comprobante.</p>${tbl(['Folio', 'Fecha', 'Concepto', '', '$Importe', '$Acumulado'], rows)}`;
};
MODALS['obs-nueva'] = (arg, m) => { const [ent, ref] = (arg || '').split(':'); m.form = true; return `<h2>Nueva observación</h2><form data-f="obs"><div class="f2"><div><label>Sobre</label>${sel('entidad', { movimiento: 'Un movimiento', periodo: 'Un mes', fondo: 'Un fondo', recibo: 'Un recibo', conteo: 'Un conteo', general: 'General' }, ent || 'movimiento')}</div><div><label>Referencia</label><input name="ref" value="${esc(ref || '')}" placeholder="M-00012, 2026-11, General…"></div><div><label>Prioridad</label>${sel('prioridad', { alta: 'Alta', media: 'Media', baja: 'Baja' }, 'media')}</div><div><label>Responsable</label>${sel('responsable', personasOpts(p => p.roles.length), '', 'Sin asignar')}</div><div><label>Fecha límite</label><input type="date" name="limite"></div></div><label>Observación</label><textarea name="texto" required minlength="5"></textarea><button style="margin-top:10px">Guardar</button></form>`; };
MODALS['obs'] = (id, m) => { const o = S.obs.find(x => x.id === id); if (!o) return null; m.form = true; const rs = S.resp.filter(r => r.observacion_id === id);
  return `<h2>Observación</h2><div class="row">${est(o.estado)}${tag('Prioridad ' + o.prioridad)}</div><dl class="dl"><dt>Sobre</dt><dd>${esc(o.entidad)} ${esc(o.referencia || '')}</dd><dt>Escribió</dt><dd>${esc(pname(o.created_by))} · ${fts(o.created_at)}</dd>${o.responsable_id ? `<dt>Responsable</dt><dd>${esc(pname(o.responsable_id))}</dd>` : ''}${o.fecha_limite ? `<dt>Fecha límite</dt><dd>${fdate(o.fecha_limite)}</dd>` : ''}</dl><p>${esc(o.texto)}</p>
  <h3>Historial</h3>${rs.length ? rs.map(r => `<div class="card" style="margin-bottom:8px"><div class="small mut">${esc(pname(r.autor_id))} · ${fts(r.created_at)}${r.estado_nuevo ? ' · cambió a ' + esc(EST[r.estado_nuevo][0]) : ''}</div>${esc(r.texto)}</div>`).join('') : '<p class="mut">Sin respuestas.</p>'}
  ${has('revisor', 'tesorero', 'secretario', 'aprobador', 'receptor') ? `<form data-f="obs-resp" data-id="${esc(id)}"><label>Respuesta</label><textarea name="texto" required></textarea>${has('revisor') ? `<label>Cambiar estado</label>${sel('estado', { pendiente: 'Pendiente', aclarada: 'Aclarada', por_ajustar: 'Por ajustar' }, '', 'Sin cambio')}` : ''}<button style="margin-top:10px">Responder</button></form>` : ''}`; };
MODALS['custodia'] = (id, m) => { const c = S.custodias.find(x => x.id === +id); m.form = true; return `<h2>${c ? 'Editar' : 'Agregar'} custodia</h2><form data-f="custodia" data-id="${esc(id || '')}"><label>Nombre</label><input name="nombre" required value="${esc(c?.nombre || '')}" placeholder="Caja tesorería, Cuenta RUT de…"><label>Tipo</label>${sel('tipo', CUSTODIA_T, c?.tipo || 'caja')}<label>Responsable</label>${sel('responsable', personasOpts(p => p.tipo === 'persona'), c?.responsable_id || '', 'Ninguno')}<label>Notas</label><input name="notas" value="${esc(c?.notas || '')}">${c ? `<label class="chk"><input type="checkbox" name="activo" ${c.activo ? 'checked' : ''}> Activa</label>` : ''}<button style="margin-top:10px">Guardar</button></form>`; };
MODALS['fondo'] = (id, m) => { const f = S.fondos.find(x => x.id === +id); m.form = true; return `<h2>${f ? 'Editar' : 'Agregar'} fondo</h2><form data-f="fondo" data-id="${esc(id || '')}"><label>Nombre</label><input name="nombre" required value="${esc(f?.nombre || '')}"><label class="chk"><input type="checkbox" name="sec" ${f?.permite_secretario ? 'checked' : ''}> El secretario registra este fondo</label>${f ? `<label class="chk"><input type="checkbox" name="activo" ${f.activo ? 'checked' : ''}> Activo</label>` : ''}<button style="margin-top:10px">Guardar</button></form>`; };
MODALS['categoria'] = (id, m) => { const c = S.cats.find(x => x.id === +id); m.form = true; return `<h2>${c ? 'Editar' : 'Agregar'} categoría</h2><form data-f="categoria" data-id="${esc(id || '')}">${c ? '' : `<label>Tipo</label>${sel('tipo', { ingreso: 'Ingreso', egreso: 'Egreso' }, 'egreso')}`}<label>Nombre</label><input name="nombre" required value="${esc(c?.nombre || '')}"><label class="chk"><input type="checkbox" name="entrega" ${c?.entrega ? 'checked' : ''}> Entrega con destinatario (pide acuerdo y confirmación de quien recibe)</label><label class="chk"><input type="checkbox" name="renta" ${c?.posible_renta ? 'checked' : ''}> Posible renta (revisar con el contador)</label>${c ? `<label class="chk"><input type="checkbox" name="activo" ${c.activo ? 'checked' : ''}> Activa</label>` : ''}<button style="margin-top:10px">Guardar</button></form>`; };
MODALS['apertura'] = (_, m) => {
  m.form = true;
  const hist = S.fondos.map(f => [f, S.movs.filter(x => x.origen === 'importado' && x.fondo_id === f.id && cuenta(x)).map(x => x.fecha).sort()]).filter(([, d]) => d.length);
  const primera = hist.length ? hist.map(([, d]) => d[0]).sort()[0] : null;
  const fecha = primera ? addDays(primera, -1) : S.cfg.fecha_inicio ? addDays(S.cfg.fecha_inicio, -1) : '';
  return `<h2>Saldo de apertura</h2><p class="small mut">Es el saldo con que parte cada fondo antes de su historia. Si cargas la historia de la auditoría, la fecha va antes de su primera fila; si partes sin historia, es el saldo del arqueo de traspaso al día anterior al inicio (${fdate(S.cfg.fecha_inicio)}).</p>
  ${hist.length ? `<div class="note"><b>Ya hay historia importada.</b> ${hist.map(([f, d]) => `${esc(f.nombre)}: desde el ${fdate(d[0])} hasta el ${fdate(d[d.length - 1])}`).join(' · ')}. En esos fondos el saldo de apertura debe tener fecha anterior a la historia: un saldo al corte contaría dos veces el mismo dinero. Para repartir el dinero entre caja y cuentas al inicio, registra traspasos entre custodias.</div>` : ''}
  <form data-f="apertura"><div class="f2"><div><label for="ap-f">Fondo</label><select id="ap-f" name="fondo">${opts(S.fondos.map(f => [f.id, f.nombre]))}</select></div><div><label for="ap-c">Custodia</label><select id="ap-c" name="custodia" required>${opts(custOpts(), '', 'Elige…')}</select></div><div><label for="ap-m">Monto (negativo si es deuda)</label><input id="ap-m" name="monto" inputmode="numeric" required></div><div><label for="ap-d">Fecha</label><input id="ap-d" type="date" name="fecha" required value="${fecha}"></div></div><button style="margin-top:10px">Cargar</button></form>`;
};
MODALS['historia'] = (_, m) => {
  m.form = true; const r = m.rev;
  const paso1 = `<form data-f="historia"><label for="hi-f">Archivo</label><input id="hi-f" type="file" name="f" accept=".csv,.xlsx,.xls,text/csv" required><button style="margin-top:10px">Revisar archivo</button></form>`;
  if (!r) return `<h2>Importar historia</h2><p class="small mut">Archivo CSV o Excel con columnas: fecha, fondo, tipo (ingreso o egreso), categoria, monto, glosa, medio, custodia, folio_original. Primero se revisa el archivo completo y ves los totales; no se escribe nada hasta que confirmes. La historia importada no se edita ni se borra.</p>${paso1}`;
  const err = r.total_errores > 0;
  return `<h2>Importar historia: revisión</h2><p><b>${esc(m.archivo)}</b>: ${r.filas} filas, ${r.nuevas} nuevas${r.repetidas ? `, ${r.repetidas} ya cargadas o repetidas` : ''}.</p>
  ${err ? `<div class="note"><b>${r.total_errores} fila(s) con error.</b> Corrige el archivo y vuelve a revisarlo; no se importa nada mientras haya errores.${tbl(['Fila', 'Error'], r.errores.map(e => ({ cells: [String(e.fila), esc(String(e.mensaje).replace(/^Fila \d+: /, ''))] })))}${r.total_errores > r.errores.length ? `<p class="small">Se muestran los primeros ${r.errores.length}.</p>` : ''}</div>` : ''}
  ${tbl(['Fondo', 'Filas nuevas', 'Desde', 'Hasta', 'Ingresos', 'Egresos', 'Neto'], (r.fondos || []).map(f => ({ cells: [esc(f.fondo), String(f.filas), fdate(f.desde), fdate(f.hasta), clp(f.ingresos), clp(f.egresos), sclp(f.neto)] })), 'No hay filas nuevas.')}
  ${!err && r.nuevas ? `<p class="small mut">Compara estos totales con la planilla antes de importar. Después no se pueden corregir sino con un ajuste.</p><div class="row"><button data-a="historia-importar">Importar ${r.nuevas} movimientos</button><button class="sec" data-a="historia-otro">Elegir otro archivo</button></div>` : `<div class="row"><button class="sec" data-a="historia-otro">Elegir otro archivo</button></div>`}`;
};
MODALS['rechazados'] = () => {
  const l = rechazados(); if (!l.length) return null;
  const det = a => [a.p_fecha && fdate(a.p_fecha), a.p_reunion, a.p_persona && pname(a.p_persona), a.p_monto != null && clp(a.p_monto), a.p_efectivo != null && 'efectivo ' + clp(a.p_efectivo), a.p_transferencias ? 'transferencias ' + clp(a.p_transferencias) : ''].filter(Boolean).map(esc).join(' · ');
  return `<h2>Registros rechazados</h2><p class="small mut">Se guardaron en este teléfono sin señal y la base no los aceptó al enviarlos, así que no están en la tesorería. Corrige la causa y vuelve a intentarlo, o regístralo de nuevo a mano y descártalo aquí.</p>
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
MODALS['cartola-imp'] = (_, m) => { m.form = true; return `<h2>Importar cartola</h2><form data-f="cartola"><label>Cuenta</label>${sel('custodia', custOpts(['cuenta_iglesia', 'cuenta_personal']), '', 'Elige…', true)}<label>Archivo del banco (CSV o Excel)</label><input type="file" name="f" accept=".csv,.xlsx,.xls,text/csv" required><button style="margin-top:10px">Importar</button></form>`; };
MODALS['ignorar'] = (id, m) => { m.form = true; return `<h2>Ignorar línea</h2><form data-f="ignorar" data-id="${esc(id)}"><label>Motivo</label><input name="nota" required minlength="5"><button style="margin-top:10px">Ignorar</button></form>`; };
MODALS['mfa'] = (_, m) => { m.form = true; return `<h2>Activar segundo factor</h2><p>Escanea el código con tu aplicación de autenticación y escribe el código de 6 dígitos que muestra.</p>${m.qr ? `<img src="${esc(m.qr)}" alt="Código QR para la aplicación" style="width:200px;height:200px;background:#fff;border-radius:8px">` : ''}${m.secret ? `<p class="small">Clave manual: <code>${esc(m.secret)}</code></p>` : ''}<form data-f="mfa-enroll"><label>Código</label><input name="c" inputmode="numeric" pattern="\\d{6}" maxlength="6" title="Escribe los 6 dígitos del código." required><button style="margin-top:10px">Verificar y activar</button></form>`; };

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
  if (p && av) { const upd = () => { const x = S.personas.find(y => y.id === p.value); av.textContent = x && (x.directorio || x.familiar_directorio) ? 'Esta persona integra el directorio o es familiar directo: el pago necesita el acuerdo que lo respalda y la aprobación de otra persona.' : ''; }; p.onchange = upd; upd(); }
}
const NO_RESTAURAR = { persona: ['clase', 'compromiso', 'monto', 'periodo'], clase: ['monto', 'compromiso'], tipo: ['categoria', 'persona'], cust: [] };
function rehacerModal(cambios) { const vals = Object.fromEntries(new FormData($('#md form'))); Object.keys(cambios).forEach(k => (NO_RESTAURAR[k] || []).forEach(x => delete vals[x])); Object.assign(S.modal, cambios); renderModal(true); const f = $('#md form'); if (!f) return; for (const [k, v] of Object.entries(vals)) { const el = f.elements[k]; if (el && v !== '' && el.type !== 'file' && el.type !== 'radio' && el.type !== 'checkbox' && !(k in cambios)) el.value = v; } }

/* =========================== acciones =========================== */
const A = {};
A.close = pedirCierre;
A['toast-x'] = cerrarToast;
A.seguir = () => marcar();
A.m = arg => { const i = arg.indexOf(':'); const k = i < 0 ? arg : arg.slice(0, i), id = i < 0 ? null : arg.slice(i + 1); openM({ k, id }); };
A.authmode = id => { S.authMode = id; draw(); };
A.recargar = () => refresh();
A['libro-todo'] = () => { S.f.mes = ''; S.f.lim = 100; draw(); };
A['libro-mas'] = () => { S.f.lim = (S.f.lim || 100) + 100; draw(); };
A.sync = () => sincronizar();
A.abrir = async id => { const a = S.adj.find(x => x.id === id); const { data, error } = await sb.storage.from('respaldos').createSignedUrl(a.path, 600); if (error) return toast(errMsg(error), true); open(data.signedUrl, '_blank', 'noopener'); };
A.imprimir = () => print();
A['persona-editar'] = id => openM({ k: 'persona', id, editar: true });
A.aprobar = id => run(() => rpc('aprobar_movimiento', { p_mov: id, p_aprobar: true }), 'Aprobado.').then(ok => ok && closeM());
A['anul-ok'] = id => run(() => rpc('resolver_anulacion', { p_id: id, p_aprobar: true }), 'Anulación aprobada. El registro queda visible como anulado.');
A['arqueo-ok'] = id => run(() => rpc('confirmar_arqueo', { p_id: id }), 'Arqueo confirmado.');
A['entrega-usuario'] = id => run(() => rpc('confirmar_entrega', { p_mov: id, p_via: 'usuario' }), 'Gracias, quedó confirmada la entrega.').then(ok => ok && closeM());
A['entrega-enlace'] = async id => {
  const mv = S.movs.find(x => x.id === id), p = S.personas.find(x => x.id === mv.persona_id);
  const tok = await run(() => rpc('generar_enlace_entrega', { p_mov: id })); if (!tok || tok === true) return;
  const url = (S.cfg.url_publica || location.origin + location.pathname).replace(/#.*$/, '').replace(/\/?$/, '/') + '#e=' + tok;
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
A['bit-mas'] = () => cargarBitacora(true);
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
A['pub-confirmar'] = async () => { try { S.pub.hecho = await rpc('confirmar_entrega_enlace', { p_token: S.pub.r.v }); } catch (e) { S.pub.err = errMsg(e); } draw(); };
A['mfa-enroll'] = async () => {
  try { const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Tesorería ' + new Date().toISOString().slice(0, 10) }); if (error) throw error; openM({ k: 'mfa', factor: data.id, qr: data.totp?.qr_code, secret: data.totp?.secret }); }
  catch (e) { toast(errMsg(e), true); }
};
A.exportar = async () => {
  toast('Preparando la exportación…');
  try {
    await cargarXLSX();
    const tablas = ['v_movimientos', 'v_asientos', 'conteos', 'recibos', 'compromisos', 'personas', 'acuerdos', 'obligaciones', 'v_cuotas', 'anulaciones', 'arqueos', 'cierres', 'observaciones', 'observacion_respuestas', 'adjuntos', 'cartola_lineas', 'fondos', 'custodias', 'categorias', 'config'];
    const wb = XLSX.utils.book_new();
    for (const t of tablas) {
      let rows; try { rows = await all(t, t === 'config' ? 'id' : t === 'v_asientos' ? 'folio' : t === 'cierres' ? 'periodo' : t.startsWith('v_cuotas') ? 'vencimiento' : 'id'); } catch { rows = []; }
      const plano = rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v && typeof v === 'object' ? JSON.stringify(v) : v])));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(plano.length ? plano : [{ sin_datos: '' }]), t.replace(/^v_/, '').slice(0, 31));
    }
    if (has('admin', 'tesorero', 'aprobador', 'revisor')) { const bit = await all('bitacora'); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bit.map(b => ({ ...b, datos: JSON.stringify(b.datos) }))), 'bitacora'); }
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
    files['indice.csv'] = new TextEncoder().encode('path;entidad;entidad_id;tipo_doc;numero;emisor;fecha_doc;sha256;subido_at\n' + lista.map(a => [a.path, a.entidad, a.entidad_id, a.tipo_doc, a.numero, a.emisor, a.fecha_doc, a.sha256, a.subido_at].map(celdaCsv).join(';')).join('\n'));
    bajar(zipSync(files), `tesoreria-adjuntos-${hoy()}.zip`, 'application/zip');
  } catch (e) { toast(errMsg(e), true); }
};
async function cargarXLSX() { if (window.XLSX) return; await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'vendor/xlsx-0.18.5.full.min.js'; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el lector de Excel.')); document.head.append(s); }); }
function bajar(data, name, type) { const u = URL.createObjectURL(new Blob([data], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }

/* ---------- lectura de archivos (cartola e historia) ---------- */
const parseMonto = v => { if (typeof v === 'number') return Math.round(v); let s = String(v ?? '').trim(); if (!s) return 0; const neg = /^-|\(.*\)|-$/.test(s); s = s.replace(/[^\d,.]/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,]/g, ''); const n = Math.round(parseFloat(s) || 0); return neg ? -n : n; };
const parseFecha = v => { if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate()); if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); } const s = String(v ?? '').trim(); let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]); } m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null; };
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
function lineasCartola(rows) {
  let hi = rows.findIndex(r => r.some(c => /fecha/i.test(String(c))) && r.some(c => /saldo|monto|cargo|abono|glosa|descrip/i.test(String(c)))); if (hi < 0) hi = 0;
  const head = rows[hi].map(c => String(c).trim().toLowerCase()), col = re => head.findIndex(h => re.test(h));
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

/* =========================== envío de formularios =========================== */
const F = {};
const fv = f => Object.fromEntries(new FormData(f));
F.auth = async (f, mode) => {
  const v = fv(f);
  if (mode === 'reset') { const { error } = await sb.auth.resetPasswordForEmail(emailNormalizar(v.e), { redirectTo: location.origin + location.pathname }); toast(error ? errMsg(error) : 'Si el correo existe, te llegará un enlace.', !!error); return; }
  const { error } = await sb.auth.signInWithPassword({ email: emailNormalizar(v.e), password: v.p }); if (error) { toast(errMsg(error), true); f.elements.p?.select?.(); return; }
  S.avisoSalida = null; await revisarMfa();
};
F.mfa = async f => {
  const { data } = await sb.auth.mfa.listFactors(); const fac = (data?.totp || []).find(x => x.status === 'verified');
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fac.id, code: fv(f).c }); if (error) return toast('Código incorrecto.', true);
  S.mfa = null; rpc('registrar_sesion', {}).catch(() => { }); refresh();
};
F['mfa-enroll'] = async f => { const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: S.modal.factor, code: fv(f).c }); if (error) return toast('Código incorrecto.', true); closeM(); toast('Segundo factor activado.'); draw(); };
F.newpass = async f => { const { error } = await sb.auth.updateUser({ password: fv(f).p }); if (error) return toast(errMsg(error), true); S.recovery = false; toast('Contraseña actualizada.'); f.reset(); draw(); };
F.init = f => run(() => rpc('inicializar', { p_nombre: fv(f).n }), 'Listo. Configura la iglesia y agrega en Personas a quien será tesorero.').then(() => { location.hash = 'config'; });
F.mov = async (f) => {
  const v = fv(f), [k, id] = (f.dataset.id || '').split(':');
  const args = { p_tipo: v.tipo, p_fondo: +v.fondo, p_monto: num(v.monto), p_fecha: v.fecha, p_custodia: +v.custodia || null, p_glosa: v.glosa, p_categoria: +v.categoria || null, p_medio: v.medio,
    p_persona: v.persona || null, p_acuerdo: v.acuerdo || null, p_fondo_destino: +v.fondo_destino || null, p_custodia_destino: +v.custodia_destino || null, p_signo: v.signo ? +v.signo : null,
    p_corrige: k === 'corrige' || k === 'ajuste' ? id : null, p_cuota: k === 'cuota' ? id : null, p_obligacion: null, p_conteo: S.modal.conteo?.id || null, p_cliente: uuid() };
  const ok = await run(async () => { const mid = await rpc('registrar_movimiento', args); await subir(f, 'movimiento', mid); }, 'Movimiento registrado.'); if (ok) closeM();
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
  const v = fv(f), cli = uuid(), adj = f.querySelector('input[type=file]')?.files?.length;
  try { localStorage.setItem('tes-ult-custodia', v.custodia); } catch { }
  const args = { p_persona: v.persona, p_clase: v.clase, p_monto: num(v.monto), p_medio: v.medio, p_custodia: +v.custodia, p_fecha: v.fecha || null, p_compromiso: v.compromiso || null, p_periodo: v.clase === 'cuota' ? v.periodo : null, p_glosa: null, p_cliente: cli, p_capturado: new Date().toISOString() };
  try {
    const r = await enviarOEncolar('registrar_recibo', args, `Recibo de ${pname(v.persona)} por ${clp(num(v.monto))}`);
    if (!r.ok) { closeM(); toast('Sin señal: el recibo quedó guardado en este teléfono. Al sincronizar se le asigna el folio.'); draw(); return; }
    if (adj) await subir(f, 'recibo', r.data.id);
    await load(); draw(); openM({ k: 'recibo', id: r.data.id }); toast('Recibo ' + fol('R', r.data.folio) + ' emitido.');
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
  const v = fv(f), id = f.dataset.id || null;
  const ok = await run(() => rpc('guardar_persona', { p_id: id, p_nombre: v.nombre, p_tipo: v.tipo, p_email: v.email || null, p_telefono: v.telefono || null, p_rut: v.rut || null, p_cargo: v.cargo || null, p_directorio: !!v.directorio, p_familiar_directorio: !!v.familiar, p_familia: v.familia || null, p_consentimiento: !!v.consent, p_consentimiento_fecha: v.consent_fecha || null, p_consentimiento_medio: v.consent_medio || null, p_activo: id ? !!v.activo : true }), 'Ficha guardada.');
  if (ok) { if (S.modal?.k === 'persona-nueva' && $('#md form[data-f=recibo]') == null) closeM(); else closeM(); }
};
F.roles = async f => { const roles = new FormData(f).getAll('r'), t = fv(f).tope; const ok = await run(() => rpc('asignar_roles', { p_persona: f.dataset.id, p_roles: roles, p_tope: t === '' ? null : num(t) }), 'Roles actualizados.'); if (ok) closeM(); };
F.anonimizar = async f => { const ok = await run(() => rpc('anonimizar_persona', { p_id: f.dataset.id, p_motivo: fv(f).motivo }), 'Datos retirados.'); if (ok) closeM(); };
F.compromiso = async f => { const v = fv(f); const ok = await run(() => rpc('guardar_compromiso', { p_id: null, p_persona: f.dataset.id, p_fondo: S.fondos.find(x => x.clave === 'templo')?.id, p_cuota: num(v.cuota), p_periodicidad: v.periodicidad, p_inicio: v.inicio, p_fin: v.fin || null, p_activo: true }), 'Compromiso guardado.'); if (ok) openM({ k: 'persona', id: f.dataset.id }); };
F.acuerdo = async f => { const v = fv(f); const ok = await run(async () => { const id = await rpc('registrar_acuerdo', { p_fecha: v.fecha, p_organo: v.organo, p_numero: v.numero || null, p_materia: v.materia, p_vigente_hasta: v.hasta || null }); await subir(f, 'acuerdo', id); }, 'Acuerdo registrado.'); if (ok) closeM(); };
F.oblig = async f => { const v = fv(f); const ok = await run(() => rpc('guardar_obligacion', { p_tipo: v.tipo, p_nombre: v.nombre, p_acreedor: v.acreedor, p_persona: v.persona || null, p_documento: v.documento || null, p_fondo: +v.fondo, p_monto: num(v.monto), p_inicio: v.inicio, p_dia_pago: num(v.dia) || null, p_notas: null }), 'Obligación guardada. Ahora carga el calendario.'); if (ok) closeM(); };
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
F['cerrar-historia'] = async f => { if (fv(f).c.trim().toUpperCase() !== 'CERRAR') return toast('Escribe CERRAR para confirmar.', true); const ok = await run(() => rpc('cerrar_historia', {}), 'Carga histórica cerrada.'); if (ok) closeM(); };
F.cartola = async f => { const v = fv(f); try { const l = lineasCartola(await leerArchivo(f.querySelector('input[type=file]').files[0])); if (!l.length) throw new Error('No se encontraron líneas con fecha y monto.'); const n = await rpc('importar_cartola', { p_custodia: +v.custodia, p_lineas: l }); toast(`${n} líneas nuevas (${l.length - n} ya estaban).`); await load(); closeM(); draw(); } catch (e) { toast(errMsg(e), true); } };
F.ignorar = async f => { const ok = await run(() => rpc('ignorar_linea', { p_linea: f.dataset.id, p_nota: fv(f).nota }), 'Línea ignorada.'); if (ok) closeM(); };

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'ov') { pedirCierre(); return; }
  if (e.target.closest('.skip')) { e.preventDefault(); $('#view').focus(); $('#view').scrollIntoView(); return; }   // sin cambiar la dirección: el # es la pantalla
  const env = e.target.closest('[data-enviado]'); if (env && env.dataset.enviado) rpc('marcar_recibo_enviado', { p_id: env.dataset.enviado }).catch(() => { });
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; e.preventDefault(); A[b.dataset.a]?.(b.dataset.id, b);
});
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (!validarFormulario(f)) return; F[f.dataset.f]?.(f, f.dataset.f === 'auth' ? f.dataset.id : e); });
// Montos con punto de miles mientras se escriben; un error marcado se borra apenas se corrige.
document.addEventListener('input', e => {
  const t = e.target; if (!t?.dataset) return;
  if (S.modal && $('#md').contains(t)) S.modal.sucio = true;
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
  if (t.getAttribute('aria-invalid') === 'true') errorDeCampo(t, revisarCampo(t));
});
// Al salir de un campo: el RUT, el correo y el teléfono quedan en su formato, y si algo no calza se avisa ahí mismo.
document.addEventListener('focusout', e => {
  const t = e.target; if (!t?.dataset || !t.form || !t.name) return;
  const k = t.dataset.v, v = String(t.value || '').trim();
  if (k === 'rut' && rutValido(v)) t.value = rutMostrar(v);
  if (k === 'email' && v) t.value = emailNormalizar(v);
  if (k === 'telefono' && telefonoValido(v)) t.value = telefonoMostrar(v);
  if ((v && k) || t.getAttribute('aria-invalid') === 'true') errorDeCampo(t, revisarCampo(t));
});
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset.pfil) return; const s = t.form?.elements[t.dataset.pfil]; if (!s) return;
  const q = t.value.trim().toLowerCase(), vis = [...s.options].filter(o => { const ok = !o.value || !q || o.text.toLowerCase().includes(q); o.hidden = !ok; return ok && o.value; });
  if (q && vis.length === 1 && s.value !== vis[0].value) { s.value = vis[0].value; s.dispatchEvent(new Event('change', { bubbles: true })); }
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset.flt && t.tagName === 'INPUT') { S.f[t.dataset.flt] = t.value; S.f.lim = 100; draw(); } });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.flt && t.tagName === 'SELECT') { S.f[t.dataset.flt] = t.value; S.f.lim = 100; draw(); }
  if (t.dataset.saldof) { S.saldoF = t.value || hoy(); draw(); }
  if (t.dataset.cierrep && t.value) { S.cierreP = t.value; draw(); }
  if (t.dataset.balanio && t.value) { S.balAnio = +t.value; draw(); }
  if (t.dataset.dyn && S.modal) { const k = t.dataset.dyn, val = t.type === 'checkbox' ? t.checked : t.value; rehacerModal({ [k]: k === 'fondo' ? +val : val, ...(k === 'persona' ? { clase: undefined, compromiso: undefined } : {}) }); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (S.modal) pedirCierre(); else cerrarToast(); return; }
  if (e.key !== 'Tab' || !S.modal) return;   // D14: el tabulador da la vuelta dentro del diálogo
  const f = [...$('#md').querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])')].filter(x => x.getClientRects().length);
  if (!f.length) { e.preventDefault(); return; }
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
});
addEventListener('hashchange', () => { const r = rutaPublica(); if (r) { cargarPublica(r); return; } if (S.pub) { S.pub = null; } closeM(); draw(); scrollTo(0, 0); });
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
sb.auth.onAuthStateChange((ev, session) => {
  S.session = session;
  if (ev === 'PASSWORD_RECOVERY') S.recovery = true;
  const uid = session?.user?.id || null;
  if (uid === lastUser && ev !== 'SIGNED_IN') { draw(); return; }
  lastUser = uid;
  if (!session) { Object.assign(S, { loaded: false, personas: [], mfa: null }); draw(); return; }
  setTimeout(async () => {
    try { const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') { S.mfa = 'verificar'; draw(); return; } } catch { }
    try { await rpc('vincular_usuario'); } catch { } actividad = Date.now(); await refresh(); revisarEsquema();
  }, 0);
});
const rp = rutaPublica(); if (rp) cargarPublica(rp);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
draw();

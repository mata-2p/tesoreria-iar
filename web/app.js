import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.1/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const clp = n => NF.format(Math.round(+n || 0));
const sclp = n => (+n < 0 ? '−' : '') + NF.format(Math.abs(Math.round(+n || 0)));
const num = v => { const x = parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10); return isNaN(x) ? 0 : x; };
const pad = n => String(n).padStart(2, '0');
const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const fdate = s => { if (!s) return ''; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : s; };
const fts = t => t ? new Date(t).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' }) : '';
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmes = p => p.length === 4 ? 'año ' + p : MES[+p.slice(5) - 1] + ' ' + p.slice(0, 4);
const DENOM = [20000, 10000, 5000, 2000, 1000, 500, 100, 50, 10];
const ROLES = { tesorero: 'Tesorero', contador: 'Contador de ofrendas', revisor: 'Pastor o revisor', consulta: 'Consulta' };
const MEDIOS = ['Transferencia', 'Efectivo', 'Depósito efectivo', 'Cheque', 'Khipu', 'Tarjeta', 'Cargo automático'];
const CULTOS = ['Domingo mañana', 'Domingo tarde', 'Culto de semana', 'Actividad especial'];
const EST = { borrador: ['Esperando firmas', 't-pe'], firmada: ['Firmada', 't-pe'], depositada: ['Depositada', 't-ok'], registrado: ['Registrado', 't-ok'], pendiente: ['Por aprobar', 't-pe'], aprobado: ['Aprobado', 't-ok'], rechazado: ['Rechazado', 't-gr'], anulado: ['Anulado', 't-gr'], abierta: ['Abierta', 't-pe'], presentada: ['Presentada', 't-pe'], cerrada: ['Cerrada', 't-ok'] };
const tag = (t, c) => `<span class="tag ${c}">${esc(t)}</span>`;
const est = e => tag(...(EST[e] || [e, 't-gr']));
const fmtRut = r => { if (!r) return ''; const [c, d] = String(r).split('-'); return (c || '').replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + (d || ''); };

/* ---------- estado ---------- */
const S = { session: null, recovery: false, loaded: false, cfg: {}, personas: [], cats: [], pres: [], actas: [], firmas: [], movs: [], rends: [], gastos: [], adj: [], cartola: [], apor: [], aportes: [], log: [],
  modal: null, busy: false, f: { mes: hoy().slice(0, 7), tipo: '', estado: '', q: '' }, rep: hoy().slice(0, 7), anioP: hoy().slice(0, 4), apoAnio: hoy().slice(0, 4) };
const me = () => S.personas.find(p => S.session && p.user_id === S.session.user.id && p.activo);
const has = r => !!me() && me().roles.includes(r);
const isT = () => has('tesorero');
const pname = id => S.personas.find(p => p.id === id)?.nombre || '—';
const cat = id => S.cats.find(c => c.id === id) || {};
const counted = m => m.estado === 'registrado' || m.estado === 'aprobado';
const signed = m => m.tipo === 'ingreso' ? +m.monto : -m.monto;
const saldoHasta = f => (+S.cfg.saldo_inicial || 0) + S.movs.filter(m => counted(m) && (!f || m.fecha < f) && (!S.cfg.fecha_saldo || m.fecha > S.cfg.fecha_saldo)).reduce((a, m) => a + signed(m), 0);
const adjDe = (ent, id) => S.adj.filter(a => a.entidad === ent && a.entidad_id === id);
const cmpF = (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.created_at || '').localeCompare(a.created_at || '');

const VIEWS = () => [['inicio', 'Inicio'], ['actas', 'Actas'], ['movimientos', 'Ingresos y egresos'], ...(isT() ? [['cartola', 'Cartola'], ['aportantes', 'Aportantes']] : []), ['rendiciones', 'Rendiciones'], ['presupuesto', 'Presupuesto'], ['reportes', 'Reportes'], ['equipo', 'Equipo'], ...((isT() || has('revisor')) ? [['bitacora', 'Bitácora']] : [])];
const view = () => { const h = location.hash.slice(1); return VIEWS().some(v => v[0] === h) ? h : 'inicio'; };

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
  const t = isT(), rv = t || has('revisor');
  const [cfg, personas, cats, pres, actas, firmas, movs, rends, gastos, adj, cartola, apor, aportes, log] = await Promise.all([
    sb.from('config').select('*').maybeSingle().then(r => r.data || {}), all('personas', 'nombre'), all('categorias', 'nombre'), all('presupuestos', 'anio'),
    all('actas', 'numero', false), all('acta_firmas', 'firmado_at'), all('movimientos', 'fecha', false), all('rendiciones', 'fecha', false), all('rendicion_gastos', 'fecha'),
    all('adjuntos', 'created_at'), t ? all('cartola_lineas', 'fecha', false) : [], t ? all('aportantes', 'nombre') : [], t ? all('aportes', 'fecha', false) : [],
    rv ? sb.from('bitacora').select('*').order('id', { ascending: false }).limit(400).then(r => r.data || []) : []]);
  Object.assign(S, { cfg, personas, cats, pres, actas, firmas, movs, rends, gastos, adj, cartola, apor, aportes, log, loaded: true });
  if ((isT() && !t) || (has('revisor') && !rv)) return load();
}
async function refresh() { try { await load(); } catch (e) { toast(errMsg(e), true); } draw(); }
function errMsg(e) { const m = e?.message || String(e); if (/JWT|session/i.test(m)) return 'Tu sesión expiró. Vuelve a entrar.'; if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión. Revisa tu internet.'; if (/check constraint.*rut/i.test(m)) return 'El RUT no es válido.'; if (/duplicate key.*email/i.test(m)) return 'Ese correo ya está registrado.'; if (/duplicate key.*rut/i.test(m)) return 'Ese RUT ya está registrado.'; return m; }
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'on' + (err ? ' err' : ''); clearTimeout(t._h); t._h = setTimeout(() => t.className = '', err ? 7000 : 3200); }
async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; }
async function run(fn, ok) {
  if (S.busy) return false; S.busy = true; document.body.style.cursor = 'progress';
  try { await fn(); if (ok) toast(ok); await load(); draw(); return true; }
  catch (e) { toast(errMsg(e), true); return false; }
  finally { S.busy = false; document.body.style.cursor = ''; }
}

/* ---------- archivos ---------- */
async function shrink(f) {
  if (!/^image\/(jpeg|png|webp)/.test(f.type) || f.size < 700000) return f;
  try { const bm = await createImageBitmap(f); const k = Math.min(1, 1800 / Math.max(bm.width, bm.height)); const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); return b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f; } catch { return f; }
}
async function subir(inp, entidad, id) {
  if (!inp?.files?.length) return 0; let n = 0;
  for (const f0 of inp.files) {
    const f = await shrink(f0);
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) throw new Error('Solo fotos (JPG, PNG, WEBP) o PDF.');
    if (f.size > 10 * 1024 * 1024) throw new Error('El archivo supera 10 MB.');
    const safe = f.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-80);
    const path = `${entidad}/${id}/${crypto.randomUUID()}-${safe}`;
    const { error } = await sb.storage.from('respaldos').upload(path, f, { contentType: f.type, upsert: false });
    if (error) throw error;
    await rpc('registrar_adjunto', { p_entidad: entidad, p_entidad_id: id, p_path: path, p_nombre: f0.name, p_mime: f.type, p_bytes: f.size }); n++;
  }
  return n;
}
const fileIn = (name = 'adj', label = 'Respaldo (foto o PDF)') => `<label>${label}</label><input type="file" name="${name}" multiple accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment">`;
const atts = list => list.length ? `<div class="atts">${list.map(a => `<button type="button" class="att" data-a="abrir" data-id="${esc(a.id)}"><span class="th" data-th="${/^image/.test(a.mime) ? esc(a.path) : ''}">${/pdf/.test(a.mime) ? 'PDF' : ''}</span><span>${esc(a.nombre)}</span></button>`).join('')}</div>` : '<p class="small mut">Sin respaldo adjunto.</p>';
async function thumbs() {
  const els = [...document.querySelectorAll('[data-th]')].filter(e => e.dataset.th && !e.style.backgroundImage); if (!els.length) return;
  const { data } = await sb.storage.from('respaldos').createSignedUrls(els.map(e => e.dataset.th), 3600);
  (data || []).forEach((d, i) => { if (d?.signedUrl && /^https?:|^data:/.test(d.signedUrl)) els[i].style.backgroundImage = `url("${d.signedUrl.replace(/"/g, '%22')}")`; });
}

/* ---------- modal ---------- */
function openM(m) { S.modal = m; $('#md').innerHTML = ''; renderModal(true); $('#ov').classList.add('on'); setTimeout(() => $('#md').querySelector('input:not([type=file]),select,textarea')?.focus(), 30); }
function closeM() { S.modal = null; $('#ov').classList.remove('on'); $('#md').innerHTML = ''; }
function renderModal(force) {
  const m = S.modal; if (!m) return; if (m.form && !force) return;
  const ae = document.activeElement; if (!force && ae && $('#md').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
  const h = MODALS[m.k](m.id); if (h == null) { closeM(); return; }
  $('#md').innerHTML = '<button class="sec x no-print" data-a="close" aria-label="Cerrar">Cerrar</button>' + h;
  if (m.k === 'acta-form') calcActa(); thumbs();
}

/* ---------- pantallas de acceso ---------- */
function authView() {
  if (S.recovery) return `<div class="card narrow"><h2>Nueva contraseña</h2><form data-f="newpass"><label for="np">Contraseña nueva (mínimo 10 caracteres)</label><input id="np" name="p" type="password" minlength="10" required autocomplete="new-password"><button style="margin-top:14px">Guardar contraseña</button></form></div>`;
  const reset = S.authMode === 'reset';
  return `<div class="card narrow"><h2>${reset ? 'Recuperar contraseña' : 'Entrar a la tesorería'}</h2>
  <form data-f="auth" data-id="${reset ? 'reset' : 'in'}"><label for="ae">Correo</label><input id="ae" name="e" type="email" required autocomplete="email">
  ${reset ? '<p class="small mut">Si la iglesia configuró el envío de correos, te llegará un enlace. Si no, pide al tesorero que te asigne una contraseña temporal.</p>' : '<label for="ap">Contraseña</label><input id="ap" name="p" type="password" minlength="6" required autocomplete="current-password">'}
  <button style="margin-top:16px;width:100%">${reset ? 'Enviar enlace' : 'Entrar'}</button></form>
  <div class="row sp small" style="margin-top:12px">${reset ? '<button class="lnk" data-a="authmode" data-id="in">Volver</button>' : '<button class="lnk" data-a="authmode" data-id="reset">Olvidé mi contraseña</button>'}</div>
  <p class="small mut">Las cuentas las crea el tesorero. Si aún no tienes una, pídesela.</p></div>`;
}
function gateView() {
  const e = S.session.user.email;
  if (!S.cfg.inicializado) return `<div class="card narrow"><h2>Configurar la tesorería</h2><p>Eres la primera persona en entrar. Quedarás como tesorero y luego podrás agregar al resto del equipo. Hazlo apenas publiques la app.</p><form data-f="init"><label for="in">Tu nombre completo</label><input id="in" name="n" required><label for="ir">Tu RUT (opcional)</label><input id="ir" name="r" placeholder="12.345.678-5"><button style="margin-top:14px">Soy el tesorero</button></form></div>`;
  return `<div class="card narrow"><h2>Tu cuenta aún no está habilitada</h2><p>Entraste como <b>${esc(e)}</b>. Pide al tesorero que te agregue en Equipo con este mismo correo y luego presiona el botón.</p><button class="sec" data-a="recargar">Ya me agregaron</button></div>`;
}

/* ---------- dibujo ---------- */
function draw() {
  const p = me(), logged = !!S.session;
  $('#brand').textContent = 'Tesorería' + (S.cfg.iglesia ? ' · ' + S.cfg.iglesia : '');
  document.title = 'Tesorería' + (S.cfg.iglesia ? ' · ' + S.cfg.iglesia : '');
  $('#who').textContent = p ? p.nombre + ' · ' + p.roles.map(r => ROLES[r]).join(', ') : logged ? S.session.user.email : '';
  $('#salir').hidden = !logged;
  if (!logged || S.recovery) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#view').innerHTML = authView(); return; }
  if (!S.loaded) { $('#view').innerHTML = '<p class="mut">Cargando…</p>'; return; }
  if (!p) { $('#hero').innerHTML = ''; $('#nav').innerHTML = ''; $('#view').innerHTML = gateView(); return; }
  const v = view(), mo = hoy().slice(0, 7), inM = S.movs.filter(m => counted(m) && m.fecha.startsWith(mo));
  const ing = inM.filter(m => m.tipo === 'ingreso').reduce((a, m) => a + +m.monto, 0), egr = inM.filter(m => m.tipo === 'egreso').reduce((a, m) => a + +m.monto, 0);
  $('#hero').innerHTML = `<div><small>Saldo en libros</small><div class="big">${clp(saldoHasta())}</div></div><div><small>Ingresos de ${MES[+mo.slice(5) - 1]}</small><div class="s">${clp(ing)}</div></div><div><small>Egresos de ${MES[+mo.slice(5) - 1]}</small><div class="s">${clp(egr)}</div></div>`;
  $('#nav').innerHTML = VIEWS().map(([k, t]) => `<a href="#${k}" class="${k === v ? 'on' : ''}">${t}</a>`).join('');
  const a = document.activeElement, aid = a?.id, ss = a?.selectionStart;
  $('#view').innerHTML = V[v]();
  if (aid && !$('#md').contains(a)) { const n = document.getElementById(aid); if (n && n !== a) { n.focus(); try { if (ss != null) n.setSelectionRange(ss, ss); } catch { } } }
  if (S.modal) renderModal();
}

const V = {};
V.inicio = () => {
  const p = me();
  const sinFirma = S.actas.filter(a => a.estado === 'borrador').length, sinDep = S.actas.filter(a => a.estado === 'firmada').length, porAp = S.movs.filter(m => m.estado === 'pendiente').length,
    rendP = S.rends.filter(r => r.estado === 'presentada').length, rendA = S.rends.filter(r => r.estado === 'abierta').length, sinConc = S.movs.filter(m => counted(m) && !m.conciliado).length,
    sinResp = S.movs.filter(m => counted(m) && m.tipo === 'egreso' && !adjDe('movimiento', m.id).length && !m.rendicion_id).length,
    cartP = S.cartola.filter(l => !l.movimiento_id && !l.acta_id && !l.ignorada).length, misRend = S.rends.filter(r => r.responsable === p.id && r.estado === 'abierta').length;
  const li = (n, t, h) => `<li class="${n ? '' : 'zero'}"><a href="#${h}" style="color:inherit">${t}</a><b>${n}</b></li>`;
  const months = []; const d = new Date(); for (let i = 5; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); months.push(x.getFullYear() + '-' + pad(x.getMonth() + 1)); }
  const mv = months.map(m => { const l = S.movs.filter(x => counted(x) && x.fecha.startsWith(m)); return { m, i: l.filter(x => x.tipo === 'ingreso').reduce((a, x) => a + +x.monto, 0), e: l.filter(x => x.tipo === 'egreso').reduce((a, x) => a + +x.monto, 0) }; });
  const mx = Math.max(1, ...mv.map(x => Math.max(x.i, x.e)));
  return `<div class="row sp" style="margin-bottom:18px"><h2 style="margin:0">Hola, ${esc(p.nombre.split(' ')[0])}</h2><div class="row">${(has('contador') || isT()) ? '<button data-a="new-acta">Nueva acta de conteo</button>' : ''}${isT() ? '<button class="sec" data-a="new-mov" data-id="ingreso">Registrar ingreso</button>' : ''}${p.roles.some(r => r !== 'consulta') ? '<button class="sec" data-a="new-mov" data-id="egreso">Solicitar egreso</button>' : ''}</div></div>
  <div class="grid"><div class="card"><h3 style="margin-top:0">Pendientes</h3><ul class="pend">
  ${li(sinFirma, 'Actas esperando firma de contadores', 'actas')}${li(sinDep, 'Actas firmadas sin depósito', 'actas')}${li(porAp, 'Egresos por aprobar', 'movimientos')}${li(rendP, 'Rendiciones presentadas por revisar', 'rendiciones')}${misRend ? li(misRend, 'Tus fondos por rendir', 'rendiciones') : li(rendA, 'Fondos entregados sin rendir', 'rendiciones')}${li(sinResp, 'Egresos sin respaldo adjunto', 'movimientos')}${isT() ? li(cartP, 'Líneas de cartola sin conciliar', 'cartola') + li(sinConc, 'Movimientos sin conciliar', 'cartola') : ''}
  </ul></div>
  <div class="card"><h3 style="margin-top:0">Últimos seis meses</h3><div class="bars">${mv.map(x => `<div class="r" style="grid-template-columns:4.5em minmax(0,1fr) 7.5em"><span>${MES[+x.m.slice(5) - 1].slice(0, 3)} ${x.m.slice(2, 4)}</span><div class="track"><div class="bar" style="width:${x.i / mx * 100}%"></div><div class="bar e" style="width:${x.e / mx * 100}%"></div></div><span class="n small">${clp(x.i - x.e)}</span></div>`).join('')}</div>
  <p class="small mut" style="margin-bottom:0"><span style="color:var(--g2)">■</span> ingresos <span style="color:var(--co)">■</span> egresos; a la derecha, el resultado del mes.</p></div></div>
  <h3>Movimientos recientes</h3>${movTable(S.movs.slice().sort(cmpF).slice(0, 8))}`;
};

function movTable(l) {
  if (!l.length) return '<div class="empty">No hay movimientos.</div>';
  return `<table class="stack"><thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Estado</th><th>Cartola</th><th class="n">Monto</th></tr></thead><tbody>${l.map(m => `<tr class="clk" data-a="mov" data-id="${esc(m.id)}"><td class="d">${fdate(m.fecha)}</td><td>${esc(cat(m.categoria_id).nombre)}</td><td>${esc(m.descripcion)}${adjDe('movimiento', m.id).length ? ' <span class="small mut">· respaldo</span>' : ''}</td><td>${est(m.estado)}</td><td>${counted(m) || m.estado === 'pendiente' ? (m.conciliado ? tag('Conciliado', 't-ok') : counted(m) ? tag('Pendiente', 't-gr') : '') : ''}</td><td class="n" style="color:${m.tipo === 'ingreso' ? 'var(--ok)' : 'var(--co2)'}">${m.tipo === 'ingreso' ? '+' : '−'}${clp(m.monto)}</td></tr>`).join('')}</tbody></table>`;
}

V.actas = () => `<div class="row sp"><h2>Actas de conteo de ofrendas</h2>${(has('contador') || isT()) ? '<button data-a="new-acta">Nueva acta</button>' : ''}</div>
 <p class="mut" style="margin-top:0">Dos personas cuentan juntas y cada una firma con su usuario. El tesorero registra el depósito con su comprobante y los ingresos se crean solos.</p>
 ${S.actas.length ? `<table class="stack"><thead><tr><th>N°</th><th>Fecha</th><th>Culto</th><th>Firmas</th><th>Estado</th><th class="n">Total</th></tr></thead><tbody>${S.actas.map(a => `<tr class="clk" data-a="acta" data-id="${esc(a.id)}"><td>${a.numero}</td><td class="d">${fdate(a.fecha)}</td><td>${esc(a.culto)}</td><td>${S.firmas.filter(f => f.acta_id === a.id).length} de 2</td><td>${est(a.estado)}${a.revisado_por ? ' ' + tag('Revisada', 't-ok') : ''}</td><td class="n">${clp(a.total)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aún no hay actas.</div>'}`;

V.movimientos = () => {
  const f = S.f;
  let l = S.movs.filter(m => (!f.mes || m.fecha.startsWith(f.mes)) && (!f.tipo || m.tipo === f.tipo) && (!f.estado || (f.estado === 'noconc' ? counted(m) && !m.conciliado : f.estado === 'sinresp' ? counted(m) && m.tipo === 'egreso' && !adjDe('movimiento', m.id).length && !m.rendicion_id : m.estado === f.estado)));
  if (f.q) { const q = f.q.toLowerCase(); l = l.filter(m => [m.descripcion, cat(m.categoria_id).nombre, m.beneficiario, m.documento, m.medio, pname(m.created_by)].join(' ').toLowerCase().includes(q)); }
  l.sort(cmpF); const ti = l.filter(m => counted(m) && m.tipo === 'ingreso').reduce((a, m) => a + +m.monto, 0), te = l.filter(m => counted(m) && m.tipo === 'egreso').reduce((a, m) => a + +m.monto, 0);
  return `<div class="row sp"><h2>Ingresos y egresos</h2><div class="row">${isT() ? '<button data-a="new-mov" data-id="ingreso">Registrar ingreso</button>' : ''}${me().roles.some(r => r !== 'consulta') ? '<button class="sec" data-a="new-mov" data-id="egreso">Solicitar egreso</button>' : ''}</div></div>
  <div class="f2" style="margin-bottom:10px"><div><label for="fm">Mes</label><input type="month" id="fm" data-flt="mes" value="${esc(f.mes)}"></div><div><label for="ft">Tipo</label><select id="ft" data-flt="tipo"><option value="">Todos</option><option value="ingreso" ${f.tipo === 'ingreso' ? 'selected' : ''}>Ingresos</option><option value="egreso" ${f.tipo === 'egreso' ? 'selected' : ''}>Egresos</option></select></div><div><label for="fe">Estado</label><select id="fe" data-flt="estado"><option value="">Todos</option>${['pendiente', 'aprobado', 'registrado', 'rechazado', 'anulado'].map(e => `<option value="${e}" ${f.estado === e ? 'selected' : ''}>${EST[e][0]}</option>`).join('')}<option value="noconc" ${f.estado === 'noconc' ? 'selected' : ''}>Sin conciliar</option><option value="sinresp" ${f.estado === 'sinresp' ? 'selected' : ''}>Egresos sin respaldo</option></select></div><div><label for="fq">Buscar</label><input id="fq" data-flt="q" value="${esc(f.q)}" placeholder="Descripción, proveedor, documento, persona"></div></div>
  <p class="small mut">${l.length} movimientos${f.mes ? ' en ' + fmes(f.mes) : ''} · ingresos ${clp(ti)} · egresos ${clp(te)} ${f.mes ? '<button class="lnk" data-a="mes-todo">Ver todos los meses</button>' : ''}</p>${movTable(l)}`;
};

V.cartola = () => {
  const pend = S.cartola.filter(l => !l.movimiento_id && !l.acta_id && !l.ignorada), sinC = S.movs.filter(m => counted(m) && !m.conciliado).sort(cmpF);
  const sug = l => S.movs.filter(m => (counted(m) || m.estado === 'pendiente') && !m.conciliado && signed(m) === +l.monto).map(m => ({ m, d: Math.abs((new Date(m.fecha) - new Date(l.fecha)) / 864e5) })).filter(x => x.d <= 10).sort((a, b) => a.d - b.d).slice(0, 3);
  const sugA = l => l.monto > 0 ? S.actas.filter(a => a.estado === 'depositada' && Math.abs((new Date(a.deposito_fecha) - new Date(l.fecha)) / 864e5) <= 10).filter(a => { const ms = S.movs.filter(m => m.acta_id === a.id && m.estado === 'registrado' && !m.conciliado); return ms.length && ms.reduce((s, m) => s + +m.monto, 0) === +l.monto; }).slice(0, 2) : [];
  return `<div class="row sp"><h2>Cartola y conciliación</h2><button data-a="imp-cartola">Importar cartola</button></div>
  <p class="mut" style="margin-top:0">Importa el archivo de movimientos que descargas del banco (CSV o Excel). Cada línea se cruza con lo registrado; lo que no calce lo creas desde aquí con un clic, por ejemplo transferencias de ofrendas o comisiones.</p>
  <h3>Líneas del banco por conciliar (${pend.length})</h3>${pend.length ? `<table class="stack"><thead><tr><th>Fecha</th><th>Descripción</th><th class="n">Monto</th><th>Sugerencia</th><th></th></tr></thead><tbody>${pend.map(l => { const s = sug(l), sa = sugA(l); return `<tr><td class="d">${fdate(l.fecha)}</td><td>${esc(l.descripcion)}${l.documento ? `<div class="small mut">Doc. ${esc(l.documento)}</div>` : ''}</td><td class="n" style="color:${l.monto > 0 ? 'var(--ok)' : 'var(--co2)'}">${sclp(l.monto)}</td><td>${[...sa.map(a => `<button class="lnk" data-a="conc-acta" data-id="${esc(a.id)}|${esc(l.id)}">Depósito del acta N° ${a.numero}</button>`), ...s.map(x => `<button class="lnk" data-a="conc" data-id="${esc(x.m.id)}|${esc(l.id)}">${fdate(x.m.fecha)} · ${esc(x.m.descripcion.slice(0, 40))}</button>`)].join('<br>') || '<span class="small mut">Sin coincidencias</span>'}</td><td><div class="row"><button class="sec" data-a="desde-linea" data-id="${esc(l.id)}">Crear movimiento</button><button class="lnk" data-a="ignorar" data-id="${esc(l.id)}">Ignorar</button></div></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">No hay líneas pendientes. Importa la cartola del mes.</div>'}
  <h3>Movimientos registrados sin conciliar (${sinC.length})</h3>${sinC.length ? `<table class="stack"><thead><tr><th>Fecha</th><th>Descripción</th><th>Medio</th><th class="n">Monto</th><th></th></tr></thead><tbody>${sinC.map(m => `<tr><td class="d">${fdate(m.fecha)}</td><td>${esc(m.descripcion)}</td><td>${esc(m.medio)}</td><td class="n">${sclp(signed(m))}</td><td>${m.medio === 'Efectivo' ? `<button class="lnk" data-a="conc-efectivo" data-id="${esc(m.id)}">Conciliar sin cartola</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Todo conciliado.</div>'}
  <h3>Historial de líneas</h3><p class="small mut">${S.cartola.length} líneas importadas · ${S.cartola.filter(l => l.movimiento_id || l.acta_id).length} conciliadas · ${S.cartola.filter(l => l.ignorada).length} ignoradas con motivo.</p>`;
};

V.aportantes = () => {
  const y = S.apoAnio, yrs = [...new Set([hoy().slice(0, 4), ...S.aportes.map(a => a.fecha.slice(0, 4))])].sort().reverse();
  const tot = id => S.aportes.filter(a => a.aportante_id === id && !a.anulado && a.fecha.startsWith(y)).reduce((s, a) => s + +a.monto, 0);
  const grandes = S.aportes.filter(a => !a.anulado && a.tipo === 'donacion' && +a.monto >= (+S.cfg.umbral_donacion || Infinity));
  return `<div class="row sp"><h2>Aportantes</h2><div class="row"><select id="apy" data-apy="1" style="width:auto">${yrs.map(x => `<option ${x === y ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="sec" data-a="new-aporte">Registrar aporte</button><button data-a="new-apo">Agregar aportante</button></div></div>
  <div class="note">Datos sensibles: solo el tesorero los ve. Registra a una persona solo con su consentimiento y anótalo. Si alguien pide que se borren sus datos, usa Anonimizar: los montos se conservan para la contabilidad y su identidad se elimina.</div>
  ${grandes.length ? `<div class="note">Hay ${grandes.length} donaciones sobre ${clp(S.cfg.umbral_donacion)}. Las donaciones grandes pueden requerir trámites tributarios; revisa con tu contador.</div>` : ''}
  ${S.apor.length ? `<table class="stack"><thead><tr><th>Nombre</th><th>RUT</th><th>Consentimiento</th><th class="n">Aportes ${esc(y)}</th><th></th></tr></thead><tbody>${S.apor.map(a => `<tr><td><b>${esc(a.nombre)}</b>${a.activo ? '' : ' ' + tag(a.anonimizado ? 'Anonimizado' : 'Inactivo', 't-gr')}</td><td class="d">${esc(fmtRut(a.rut))}</td><td class="small">${a.consentimiento ? fdate(a.consentimiento_fecha) + ' · ' + esc(a.consentimiento_medio) : ''}</td><td class="n">${clp(tot(a.id))}</td><td><div class="row">${a.anonimizado ? '' : `<button class="lnk" data-a="cert" data-id="${esc(a.id)}">Certificado</button><button class="lnk" data-a="edit-apo" data-id="${esc(a.id)}">Editar</button><button class="lnk" data-a="anon" data-id="${esc(a.id)}">Anonimizar</button>`}</div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sin aportantes registrados.</div>'}`;
};

V.rendiciones = () => `<div class="row sp"><h2>Rendiciones de fondos</h2>${isT() ? '<button data-a="new-rend">Entregar fondo por rendir</button>' : ''}</div>
 <p class="mut" style="margin-top:0">Quien recibe dinero para una compra sube aquí sus boletas desde el celular. El revisor cierra la rendición; si sobra dinero, la devolución queda como ingreso.</p>
 ${S.rends.length ? `<table class="stack"><thead><tr><th>Fecha</th><th>Responsable</th><th>Propósito</th><th>Estado</th><th class="n">Entregado</th><th class="n">Rendido</th></tr></thead><tbody>${S.rends.map(r => `<tr class="clk" data-a="rend" data-id="${esc(r.id)}"><td class="d">${fdate(r.fecha)}</td><td>${esc(pname(r.responsable))}</td><td>${esc(r.proposito)}</td><td>${est(r.estado)}</td><td class="n">${clp(r.monto)}</td><td class="n">${clp(gastado(r.id))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No hay fondos por rendir.</div>'}`;
const gastado = id => S.gastos.filter(g => g.rendicion_id === id).reduce((a, g) => a + +g.monto, 0);

V.presupuesto = () => {
  const y = S.anioP, yrs = [...new Set([hoy().slice(0, 4), String(+hoy().slice(0, 4) + 1), ...S.pres.map(p => String(p.anio))])].sort().reverse();
  const real = id => S.movs.filter(m => counted(m) && m.categoria_id === id && m.fecha.startsWith(y)).reduce((a, m) => a + +m.monto, 0);
  const pr = id => +(S.pres.find(p => p.anio === +y && p.categoria_id === id)?.monto || 0);
  const frac = y === hoy().slice(0, 4) ? (new Date() - new Date(+y, 0, 1)) / (new Date(+y + 1, 0, 1) - new Date(+y, 0, 1)) : (y < hoy().slice(0, 4) ? 1 : 0);
  const tabla = tipo => { const cs = S.cats.filter(c => c.tipo === tipo && (c.activo || pr(c.id) || real(c.id))); const tp = cs.reduce((a, c) => a + pr(c.id), 0), tr = cs.reduce((a, c) => a + real(c.id), 0);
    return `<table class="stack"><thead><tr><th>Categoría</th><th class="n">Presupuesto</th><th class="n">Real</th><th>Avance</th></tr></thead><tbody>${cs.map(c => { const p = pr(c.id), r = real(c.id), pc = p ? r / p * 100 : 0; const alerta = tipo === 'egreso' && p && r > p * Math.max(frac, .0001) * 1.1;
      return `<tr><td>${esc(c.nombre)}</td><td class="n">${isT() ? `<input data-pres="${c.id}" value="${p || ''}" inputmode="numeric" placeholder="0" style="max-width:9em;text-align:right" aria-label="Presupuesto ${esc(c.nombre)}">` : clp(p)}</td><td class="n">${clp(r)}</td><td style="min-width:140px">${p ? `<div class="bar ${tipo === 'egreso' ? 'e' : ''}" style="width:${Math.min(100, pc)}%"></div><span class="small ${alerta ? 't-pe' : 'mut'}">${Math.round(pc)}%${alerta ? ' · sobre lo esperado a la fecha' : ''}</span>` : '<span class="small mut">Sin presupuesto</span>'}</td></tr>`; }).join('')}
    <tr><td><b>Total</b></td><td class="n"><b>${clp(tp)}</b></td><td class="n"><b>${clp(tr)}</b></td><td class="small mut">${tp ? Math.round(tr / tp * 100) + '%' : ''}</td></tr></tbody></table>`; };
  return `<div class="row sp"><h2>Presupuesto ${esc(y)}</h2><select id="pry" data-pry="1" style="width:auto">${yrs.map(x => `<option ${x === y ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
  <p class="mut" style="margin-top:0">${frac > 0 && frac < 1 ? `Ha transcurrido el ${Math.round(frac * 100)}% del año. ` : ''}${isT() ? 'Escribe el monto anual por categoría; se guarda al salir del campo.' : ''}</p>
  <h3>Egresos</h3>${tabla('egreso')}<h3>Ingresos</h3>${tabla('ingreso')}`;
};

function periodo(per) {
  const l = S.movs.filter(m => counted(m) && m.fecha.startsWith(per)); const start = per.length === 4 ? per + '-01-01' : per + '-01';
  const si = saldoHasta(start); const sum = t => { const o = {}; l.filter(m => m.tipo === t).forEach(m => { const k = cat(m.categoria_id).nombre; o[k] = (o[k] || 0) + +m.monto; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const I = sum('ingreso'), E = sum('egreso'), ti = I.reduce((a, x) => a + x[1], 0), te = E.reduce((a, x) => a + x[1], 0);
  return { l, si, I, E, ti, te, sf: si + ti - te, renta: l.filter(m => cat(m.categoria_id).posible_renta) };
}
V.reportes = () => {
  const per = S.rep, r = periodo(per), mx = Math.max(1, ...r.I.map(x => x[1]), ...r.E.map(x => x[1]));
  const yrs = [...new Set([hoy().slice(0, 4), ...S.movs.map(m => m.fecha.slice(0, 4))])].sort().reverse();
  const bars = (L, e) => L.length ? `<div class="bars">${L.map(([k, v]) => `<div class="r"><span>${esc(k)}</span><div class="bar ${e ? 'e' : ''}" style="width:${v / mx * 100}%"></div><span class="n">${clp(v)}</span></div>`).join('')}</div>` : '<p class="mut">Sin movimientos.</p>';
  const acP = S.actas.filter(a => a.fecha.startsWith(per));
  return `<div class="only-print"><h2>${esc(S.cfg.iglesia || '')} · Informe de tesorería</h2><p>${S.cfg.rut ? 'RUT ' + esc(fmtRut(S.cfg.rut)) + ' · ' : ''}Emitido el ${fdate(hoy())} por ${esc(me().nombre)}</p></div>
  <div class="row sp"><h2>Reporte de ${fmes(per)}</h2><div class="row no-print"><input type="month" id="rm" data-rep="1" value="${per.length === 7 ? esc(per) : ''}" style="width:auto"><select id="ry" data-rep="1" style="width:auto"><option value="">Año completo…</option>${yrs.map(y => `<option ${per === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div></div>
  <div class="grid" style="margin-bottom:8px"><div class="card"><dl class="dl"><dt>Saldo inicial</dt><dd>${clp(r.si)}</dd><dt>Ingresos</dt><dd style="color:var(--ok)">+${clp(r.ti)}</dd><dt>Egresos</dt><dd style="color:var(--co2)">−${clp(r.te)}</dd><dt>Saldo final</dt><dd class="tot">${clp(r.sf)}</dd></dl></div>
  <div class="card"><dl class="dl"><dt>Actas del período</dt><dd>${acP.length} (${acP.filter(a => a.estado === 'depositada').length} depositadas, ${acP.filter(a => a.revisado_por).length} revisadas)</dd><dt>Egresos aprobados</dt><dd>${r.l.filter(m => m.tipo === 'egreso').length}</dd><dt>Sin respaldo</dt><dd>${r.l.filter(m => m.tipo === 'egreso' && !adjDe('movimiento', m.id).length && !m.rendicion_id).length}</dd><dt>Sin conciliar</dt><dd>${r.l.filter(m => !m.conciliado).length}</dd></dl>
  <div class="row no-print"><button class="sec" data-a="print">Imprimir o PDF</button><button class="sec" data-a="csv">Descargar CSV</button></div></div></div>
  ${r.renta.length ? `<div class="note">Hay ${r.renta.length} ingresos en categorías que podrían ser renta tributable (${clp(r.renta.reduce((a, m) => a + +m.monto, 0))}). Muéstraselos a tu contador.</div>` : ''}
  <h3>Ingresos por categoría</h3>${bars(r.I)}<h3>Egresos por categoría</h3>${bars(r.E, 1)}<h3>Detalle</h3>${movTable(r.l.slice().sort(cmpF))}`;
};

V.equipo = () => {
  const c = S.cfg, t = isT();
  return `<div class="row sp"><h2>Equipo y responsables</h2>${t ? '<button data-a="new-per">Agregar persona</button>' : ''}</div>
  <table class="stack"><thead><tr><th>Nombre</th><th>Roles</th><th>Correo</th><th>Cuenta</th><th></th></tr></thead><tbody>${S.personas.map(p => `<tr><td><b>${esc(p.nombre)}</b>${p.cargo ? `<div class="small mut">${esc(p.cargo)}</div>` : ''}</td><td>${p.roles.map(r => ROLES[r]).join(', ')}</td><td class="small">${esc(p.email || '')}</td><td>${!p.activo ? tag('Inactivo', 't-gr') : p.user_id ? tag('Activa', 't-ok') : p.email ? tag('Invitado', 't-pe') : '<span class="small mut">Sin cuenta: firma en papel</span>'}</td><td>${t ? `<button class="lnk" data-a="edit-per" data-id="${esc(p.id)}">Editar</button>` : ''}</td></tr>`).join('')}</tbody></table>
  <div class="row" style="margin-top:10px"><button class="sec" data-a="mipass">Cambiar mi contraseña</button></div>
  ${t ? '<p class="small mut">Para sumar a alguien: agrégalo aquí con su correo y crea su cuenta en Supabase con ese mismo correo y una contraseña temporal (ver la guía). Al entrar queda habilitado con su rol y puede cambiar la contraseña.</p>' : ''}
  <h3>Cómo funcionan los roles</h3><dl class="dl"><dt>Tesorero</dt><dd>Registra ingresos, depósitos, cartola y aportantes; entrega fondos; administra el equipo.</dd><dt>Contador de ofrendas</dt><dd>Crea y firma actas de conteo. Un acta necesita dos firmas de personas distintas.</dd><dt>Pastor o revisor</dt><dd>Aprueba egresos y rendiciones, marca actas revisadas y verifica la bitácora. Nadie aprueba lo que pidió o registró.</dd><dt>Consulta</dt><dd>Ve los movimientos y reportes, sin modificar. Nunca ve los datos de aportantes.</dd></dl>
  <h3>Configuración</h3><div class="card"><dl class="dl"><dt>Iglesia</dt><dd>${esc(c.iglesia)}${c.rut ? ' · RUT ' + esc(fmtRut(c.rut)) : ''}</dd><dt>Saldo inicial</dt><dd>${clp(c.saldo_inicial)}${c.fecha_saldo ? ' al ' + fdate(c.fecha_saldo) : ' (define la fecha de la cartola)'}</dd><dt>Aprobación</dt><dd>${+c.umbral_autoaprobacion ? 'Egresos del tesorero hasta ' + clp(c.umbral_autoaprobacion) + ' se aprueban solos; el resto, un revisor.' : 'Todo egreso requiere aprobación de un revisor.'}</dd><dt>Aviso de donación grande</dt><dd>${clp(c.umbral_donacion)}</dd></dl>
  ${t ? '<div class="row"><button class="sec" data-a="cfg">Editar configuración</button><button class="sec" data-a="cats">Categorías</button><button class="sec" data-a="respaldo">Descargar respaldo completo</button></div>' : ''}</div>`;
};

const DESC_TABLA = { personas: 'Equipo', actas: 'Acta', acta_firmas: 'Firma de acta', movimientos: 'Movimiento', rendiciones: 'Rendición', rendicion_gastos: 'Gasto rendido', aportantes: 'Aportante', aportes: 'Aporte', cartola_lineas: 'Cartola', adjuntos: 'Respaldo', config: 'Configuración', categorias: 'Categoría', presupuestos: 'Presupuesto' };
const resumenLog = e => { const d = e.datos || {}; if (e.accion === 'INSERT') { const x = d; return [x.descripcion, x.nombre, x.proposito, x.culto && ('Acta ' + (x.numero || '') + ' ' + x.culto), x.monto && clp(x.monto), x.total && clp(x.total), x.via && ('firma ' + x.via)].filter(Boolean).join(' · '); } return Object.entries(d).filter(([k]) => !/_at$|^id$/.test(k)).map(([k, v]) => `${k}: ${Array.isArray(v) ? (typeof v[1] === 'object' && v[1] !== null ? '…' : v[1]) : ''}`).join(', '); };
V.bitacora = () => `<div class="row sp"><h2>Bitácora</h2><button class="sec" data-a="verificar">Verificar integridad</button></div><p class="mut" style="margin-top:0">Cada cambio queda registrado con su autor y la hora, encadenado con una huella digital: si alguien alterara un registro antiguo, la verificación lo detecta. Se muestran los últimos 400.</p>
 ${S.log.length ? `<table class="stack"><thead><tr><th>Fecha y hora</th><th>Persona</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>${S.log.map(e => `<tr><td class="small d">${fts(e.ts)}</td><td>${esc(e.persona_id ? pname(e.persona_id) : 'Sistema')}</td><td>${esc((e.accion === 'INSERT' ? 'Creó ' : 'Cambió ') + (DESC_TABLA[e.tabla] || e.tabla).toLowerCase())}</td><td class="small">${esc(resumenLog(e)).slice(0, 220)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sin registros.</div>'}`;

/* ---------- modales ---------- */
const MODALS = {};
const opts = (l, sel) => l.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const perOpts = (sel, filt = () => true) => S.personas.filter(p => p.activo && filt(p)).map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('');
const catOpts = (tipo, sel) => S.cats.filter(c => c.tipo === tipo && c.activo).map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
MODALS.txt = t => t;
MODALS.mipass = () => `<h2>Cambiar mi contraseña</h2><form data-f="newpass"><label for="np">Contraseña nueva (mínimo 10 caracteres)</label><input id="np" name="p" type="password" minlength="10" required autocomplete="new-password"><button style="margin-top:14px">Guardar</button></form>`;

MODALS['acta-form'] = () => `<h2>Nueva acta de conteo</h2><form data-f="acta"><div class="f2"><div><label for="af">Fecha</label><input type="date" id="af" name="fecha" value="${hoy()}" max="${hoy()}" required></div><div><label for="ac">Culto o actividad</label><select id="ac" name="culto">${opts(CULTOS)}</select></div></div>
 <h3>Conteo de efectivo</h3><table class="denom"><thead><tr><th>Billete o moneda</th><th class="n">Cantidad</th><th class="n">Subtotal</th></tr></thead><tbody>${DENOM.map(d => `<tr><td>${clp(d)}</td><td style="width:8em"><input name="d${d}" inputmode="numeric" placeholder="0" aria-label="Cantidad de ${clp(d)}"></td><td class="n" data-sub="${d}">$0</td></tr>`).join('')}</tbody></table>
 <div class="row sp" style="margin:12px 0"><span class="mut">Total contado</span><span class="tot" id="atot">$0</span></div>
 <h3>¿De qué es este dinero?</h3><div class="f2"><div><label for="adz">Diezmos (sobres)</label><input id="adz" name="diezmos" inputmode="numeric" placeholder="0"></div><div><label for="aof">Ofrenda general</label><input id="aof" name="ofrenda" inputmode="numeric" placeholder="0"></div><div><label for="aes">Ofrenda especial</label><input id="aes" name="especial" inputmode="numeric" placeholder="0"></div><div><label for="aen">Motivo de la especial</label><input id="aen" name="motivo" placeholder="Misiones, construcción…"></div></div>
 <p id="adif" class="small"></p><label for="aob">Observaciones</label><textarea id="aob" name="obs" placeholder="Billetes en mal estado, sobres sin nombre, etc."></textarea>
 ${fileIn('adj', 'Foto del acta en papel (opcional)')}<div class="row" style="margin-top:16px"><button>Guardar acta</button><span class="small mut">Luego cada contador la firma con su usuario.</span></div></form>`;
function calcActa() {
  const f = $('#md form[data-f=acta]'); if (!f) return { t: 0, ds: 0 }; let t = 0;
  DENOM.forEach(d => { const s = num(f['d' + d].value) * d; t += s; f.querySelector(`[data-sub="${d}"]`).textContent = clp(s); });
  $('#atot').textContent = clp(t); const ds = num(f.diezmos.value) + num(f.ofrenda.value) + num(f.especial.value), el = $('#adif');
  el.textContent = ds === t ? (t ? 'El desglose cuadra con el total contado.' : '') : 'El desglose suma ' + clp(ds) + ' y el conteo ' + clp(t) + '. Deben cuadrar para guardar.';
  el.style.color = ds === t ? 'var(--ok)' : 'var(--co2)'; return { t, ds };
}

MODALS.acta = id => {
  const a = S.actas.find(x => x.id === id); if (!a) return null; const f = S.firmas.filter(x => x.acta_id === id), p = me(), mine = f.some(x => x.persona_id === p.id);
  const canSign = (has('contador') || isT()) && !mine && a.estado === 'borrador', papel = isT() && a.estado === 'borrador', den = a.denominaciones || {};
  return `<h2>Acta N° ${a.numero} · ${esc(a.culto)}</h2><p class="mut">${fdate(a.fecha)} · ${est(a.estado)} ${a.revisado_por ? tag('Revisada por ' + pname(a.revisado_por), 't-ok') : ''}</p>
 <div class="row sp"><span>Total contado</span><span class="tot">${clp(a.total)}</span></div>
 <table style="margin:10px 0"><tbody>${DENOM.filter(d => +den[d]).map(d => `<tr><td>${clp(d)} × ${+den[d]}</td><td class="n">${clp(d * den[d])}</td></tr>`).join('')}<tr><td>Diezmos</td><td class="n">${clp(a.diezmos)}</td></tr><tr><td>Ofrenda general</td><td class="n">${clp(a.ofrenda)}</td></tr>${+a.especial ? `<tr><td>Ofrenda especial${a.especial_motivo ? ' · ' + esc(a.especial_motivo) : ''}</td><td class="n">${clp(a.especial)}</td></tr>` : ''}</tbody></table>
 ${a.observaciones ? `<p><b>Observaciones:</b> ${esc(a.observaciones)}</p>` : ''}
 <h3>Firmas</h3><div class="sig">${[0, 1].map(i => f[i] ? `<div class="s done"><b>${esc(pname(f[i].persona_id))}</b><div class="small mut">${f[i].via === 'papel' ? 'Firma en papel registrada por ' + esc(pname(f[i].registrado_por)) : 'Firmó con su usuario'} · ${fts(f[i].firmado_at)}</div></div>` : `<div class="s mut">Contador ${i + 1}: pendiente</div>`).join('')}</div>
 <div class="row" style="margin-top:12px">${canSign ? `<button data-a="firmar" data-id="${esc(a.id)}">Firmar como contador</button>` : ''}${papel ? `<button class="sec" data-a="papel" data-id="${esc(a.id)}">Registrar firma en papel</button>` : ''}</div>
 <h3>Respaldos del conteo</h3>${atts(adjDe('acta', a.id))}<form data-f="adj" data-id="acta|${esc(a.id)}" class="row">${fileIn()}<button class="sec">Subir</button></form>
 ${a.estado === 'depositada' ? `<h3>Depósito</h3><dl class="dl"><dt>Fecha</dt><dd>${fdate(a.deposito_fecha)}</dd><dt>Monto</dt><dd>${clp(a.deposito_monto)}${+a.deposito_monto !== +a.total ? ' <b style="color:var(--co2)">difiere del conteo</b>' : ''}</dd><dt>Comprobante</dt><dd>${esc(a.deposito_comprobante || '—')}</dd><dt>Registró</dt><dd>${esc(pname(a.depositado_por))} · ${fts(a.depositado_at)}</dd></dl>${atts(adjDe('deposito', a.id))}${isT() ? `<form data-f="adj" data-id="deposito|${esc(a.id)}" class="row">${fileIn('adj', 'Comprobante de depósito')}<button class="sec">Subir</button></form>` : ''}` : ''}
 ${a.estado === 'firmada' && isT() ? `<h3>Registrar depósito</h3><form data-f="dep" data-id="${esc(a.id)}"><div class="f2"><div><label for="dfe">Fecha del depósito</label><input type="date" id="dfe" name="fecha" value="${hoy()}" max="${hoy()}" required></div><div><label for="dmo">Monto depositado</label><input id="dmo" name="monto" inputmode="numeric" value="${a.total}" required></div><div><label for="dre">N° de comprobante</label><input id="dre" name="ref"></div></div>${fileIn('adj', 'Foto del comprobante')}<button style="margin-top:12px">Registrar depósito y crear ingresos</button></form>` : ''}
 ${a.estado !== 'borrador' && !a.revisado_por && has('revisor') ? `<div class="row" style="margin-top:14px"><button class="sec" data-a="revisar" data-id="${esc(a.id)}">Marcar como revisada</button></div>` : ''}
 <p class="small mut" style="margin-top:18px">Creada por ${esc(pname(a.created_by))} · ${fts(a.created_at)}</p>`;
};
MODALS.papel = id => { const ya = S.firmas.filter(f => f.acta_id === id).map(f => f.persona_id); const o = S.personas.filter(p => p.activo && !p.user_id && p.roles.includes('contador') && !ya.includes(p.id));
  return `<h2>Registrar firma en papel</h2><p>Para un contador sin cuenta que firmó el acta en papel. Adjunta la foto del acta firmada.</p>${o.length ? `<form data-f="papel" data-id="${esc(id)}"><label for="pp">Contador</label><select id="pp" name="pid">${o.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select>${fileIn('adj', 'Foto del acta firmada')}<button style="margin-top:12px">Registrar firma</button></form>` : '<p class="note">No hay contadores sin cuenta disponibles. Agrégalos en Equipo con rol de contador y sin correo.</p>'}`; };

MODALS['mov-form'] = arg => {
  const [tipo, lid] = String(arg).split('|'), e = tipo === 'egreso', l = lid ? S.cartola.find(x => x.id === lid) : null;
  return `<h2>${e ? (isT() ? 'Registrar egreso' : 'Solicitar egreso') : 'Registrar ingreso'}</h2>${l ? `<p class="note ok">Desde la cartola: ${fdate(l.fecha)} · ${esc(l.descripcion)} · ${clp(l.monto)}. Quedará conciliado.</p>` : ''}<form data-f="mov" data-id="${esc(arg)}"><div class="f2"><div><label for="mf">Fecha</label><input type="date" id="mf" name="fecha" value="${l ? l.fecha : hoy()}" required></div><div><label for="mm">Monto</label><input id="mm" name="monto" inputmode="numeric" required placeholder="0" value="${l ? Math.abs(l.monto) : ''}" ${l ? 'readonly' : ''}></div><div><label for="mc">Categoría</label><select id="mc" name="cat">${catOpts(tipo)}</select></div><div><label for="mme">Medio</label><select id="mme" name="medio">${opts(MEDIOS, l ? (e ? 'Transferencia' : 'Transferencia') : undefined)}</select></div></div>
 <label for="md2">Descripción</label><input id="md2" name="desc" required minlength="3" value="${l ? esc(l.descripcion) : ''}" placeholder="${e ? 'Ej. cuenta de luz noviembre' : 'Ej. transferencia de ofrenda'}">
 <div class="f2"><div><label for="mb">${e ? 'Proveedor o beneficiario' : 'Origen (opcional)'}</label><input id="mb" name="benef"></div><div><label for="mdoc">N° boleta, factura o comprobante</label><input id="mdoc" name="doc" value="${l?.documento ? esc(l.documento) : ''}"></div>${e ? `<div><label for="ms">Solicitado por</label><select id="ms" name="sol">${perOpts(me().id)}</select></div>` : ''}</div>
 ${fileIn()}${e && !l ? '<p class="small mut">Quedará pendiente hasta que un pastor o revisor lo apruebe.</p>' : ''}<button style="margin-top:12px">${e ? (l ? 'Registrar egreso' : 'Enviar a aprobación') : 'Registrar ingreso'}</button></form>`;
};

MODALS.mov = id => {
  const m = S.movs.find(x => x.id === id); if (!m) return null; const p = me();
  const canAp = m.estado === 'pendiente' && (has('revisor') || isT()) && p.id !== m.created_by && p.id !== m.solicitado_por;
  const why = m.estado === 'pendiente' && (has('revisor') || isT()) && !canAp ? '<p class="small mut">No puedes aprobar este egreso porque lo pediste o registraste tú.</p>' : '';
  const linea = S.cartola.find(l => l.movimiento_id === m.id || (m.acta_id && l.acta_id === m.acta_id)), acta = m.acta_id && S.actas.find(a => a.id === m.acta_id);
  return `<h2>${m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'} · ${clp(m.monto)}</h2><p class="mut">${est(m.estado)} ${counted(m) ? (m.conciliado ? tag('Conciliado', 't-ok') : tag('Sin conciliar', 't-gr')) : ''}</p>
 <dl class="dl"><dt>Fecha</dt><dd>${fdate(m.fecha)}</dd><dt>Categoría</dt><dd>${esc(cat(m.categoria_id).nombre)}</dd><dt>Descripción</dt><dd>${esc(m.descripcion)}</dd><dt>Medio</dt><dd>${esc(m.medio)}</dd>${m.beneficiario ? `<dt>${m.tipo === 'egreso' ? 'Beneficiario' : 'Origen'}</dt><dd>${esc(m.beneficiario)}</dd>` : ''}${m.documento ? `<dt>Documento</dt><dd>${esc(m.documento)}</dd>` : ''}${m.solicitado_por ? `<dt>Solicitado por</dt><dd>${esc(pname(m.solicitado_por))}</dd>` : ''}${acta ? `<dt>Origen</dt><dd><button class="lnk" data-a="acta" data-id="${esc(acta.id)}">Acta N° ${acta.numero}</button></dd>` : ''}${m.rendicion_id ? `<dt>Rendición</dt><dd><button class="lnk" data-a="rend" data-id="${esc(m.rendicion_id)}">Ver rendición</button></dd>` : ''}
 <dt>Registrado por</dt><dd>${esc(pname(m.created_by))} · ${fts(m.created_at)}</dd>${m.aprobado_at ? `<dt>${m.estado === 'rechazado' ? 'Rechazado' : 'Aprobado'} por</dt><dd>${m.aprobacion_auto ? 'Aprobación automática bajo el monto límite' : esc(pname(m.aprobado_por))} · ${fts(m.aprobado_at)}${m.nota_aprobacion ? '<br>' + esc(m.nota_aprobacion) : ''}</dd>` : ''}${m.anulado_at ? `<dt>Anulado por</dt><dd>${esc(pname(m.anulado_por))} · ${fts(m.anulado_at)}<br>${esc(m.motivo_anulacion)}</dd>` : ''}${linea ? `<dt>Cartola</dt><dd>${fdate(linea.fecha)} · ${esc(linea.descripcion)}</dd>` : ''}${m.conciliado_nota ? `<dt>Conciliación</dt><dd>${esc(m.conciliado_nota)}</dd>` : ''}</dl>
 <h3>Respaldos</h3>${atts(adjDe('movimiento', m.id))}${m.estado !== 'anulado' ? `<form data-f="adj" data-id="movimiento|${esc(m.id)}" class="row">${fileIn()}<button class="sec">Subir</button></form>` : ''}
 ${canAp ? `<h3>Aprobación</h3><form data-f="aprob" data-id="${esc(m.id)}"><label for="an">Nota (obligatoria si rechazas)</label><input id="an" name="nota"><div class="row" style="margin-top:10px"><button name="ok" value="1">Aprobar</button><button class="warn" name="ok" value="0">Rechazar</button></div></form>` : why}
 <div class="row" style="margin-top:16px">${isT() && m.conciliado ? `<button class="sec" data-a="desconc" data-id="${esc(m.id)}">Quitar conciliación</button>` : ''}${isT() && !['anulado', 'rechazado'].includes(m.estado) && !m.acta_id ? `<button class="sec" data-a="anular" data-id="${esc(m.id)}">Anular</button>` : ''}</div>`;
};
MODALS.motivo = arg => { const [k, id] = arg.split('|'); const T = { anular: ['Anular movimiento', 'El movimiento no se borra: queda visible como anulado con tu nombre y el motivo.', 'Anular'], ignorar: ['Ignorar línea de cartola', 'Por ejemplo, un traspaso entre cuentas propias. Queda registrado con el motivo.', 'Ignorar'], efectivo: ['Conciliar sin cartola', 'Para gastos pagados en efectivo que no pasan por el banco.', 'Conciliar'], anon: ['Anonimizar aportante', 'Se borran nombre, RUT y contacto. Los montos se conservan sin identidad. No se puede deshacer.', 'Anonimizar'] }[k];
  return `<h2>${T[0]}</h2><p>${T[1]}</p><form data-f="motivo" data-id="${esc(arg)}"><label for="mo">Motivo</label><input id="mo" name="motivo" required minlength="5"><button class="${k === 'anon' || k === 'anular' ? 'warn' : ''}" style="margin-top:12px">${T[2]}</button></form>`; };

MODALS['rend-form'] = () => `<h2>Entregar fondo por rendir</h2><form data-f="rend"><div class="f2"><div><label for="rf">Fecha</label><input type="date" id="rf" name="fecha" value="${hoy()}" required></div><div><label for="rr">Responsable</label><select id="rr" name="resp">${perOpts()}</select></div><div><label for="rmo">Monto entregado</label><input id="rmo" name="monto" inputmode="numeric" required></div><div><label for="rme">Medio</label><select id="rme" name="medio">${opts(MEDIOS)}</select></div></div><label for="rp">Propósito</label><input id="rp" name="prop" required placeholder="Ej. compras para escuela dominical"><p class="small mut">Se crea un egreso en Fondos por rendir que debe aprobar un revisor.</p><button style="margin-top:8px">Entregar fondo</button></form>`;
MODALS.rend = id => {
  const r = S.rends.find(x => x.id === id); if (!r) return null; const p = me(), gs = S.gastos.filter(g => g.rendicion_id === id), g = gastado(id), dif = r.monto - g;
  const canAdd = r.estado === 'abierta' && (p.id === r.responsable || isT()), canRev = r.estado === 'presentada' && has('revisor') && p.id !== r.responsable && p.id !== r.created_by;
  return `<h2>${esc(r.proposito)}</h2><p class="mut">${est(r.estado)} · ${esc(pname(r.responsable))} · entregado el ${fdate(r.fecha)}</p>
 <dl class="dl"><dt>Entregado</dt><dd>${clp(r.monto)}</dd><dt>Gastado</dt><dd>${clp(g)}</dd><dt>${dif >= 0 ? 'Por devolver' : 'Por reembolsar'}</dt><dd class="tot">${clp(Math.abs(dif))}</dd></dl>
 <h3>Gastos rendidos</h3>${gs.length ? `<table class="stack"><thead><tr><th>Fecha</th><th>Detalle</th><th>Boleta</th><th class="n">Monto</th></tr></thead><tbody>${gs.map(x => `<tr><td class="d">${fdate(x.fecha)}</td><td>${esc(x.descripcion)}<div class="small mut">${esc(pname(x.created_by))}</div></td><td>${atts(adjDe('gasto', x.id))}</td><td class="n">${clp(x.monto)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aún no hay gastos.</p>'}
 ${canAdd ? `<form data-f="gasto" data-id="${esc(r.id)}" class="card" style="margin-top:12px"><b>Agregar gasto</b><div class="f2"><div><label for="gf">Fecha</label><input type="date" id="gf" name="fecha" value="${hoy()}"></div><div><label for="gm">Monto</label><input id="gm" name="monto" inputmode="numeric" required></div></div><label for="gd">Detalle</label><input id="gd" name="desc" required>${fileIn('adj', 'Foto de la boleta')}<button style="margin-top:10px">Agregar gasto</button></form><div class="row" style="margin-top:12px"><button data-a="presentar" data-id="${esc(r.id)}" ${gs.length ? '' : 'disabled'}>Presentar rendición</button></div>` : ''}
 ${canRev ? `<div class="row" style="margin-top:14px"><button data-a="cerrar" data-id="${esc(r.id)}|1">Aprobar y cerrar</button><button class="warn" data-a="cerrar" data-id="${esc(r.id)}|0">Devolver para corregir</button></div><p class="small mut">${dif > 0 ? 'Al cerrar se registra un ingreso por la devolución de ' + clp(dif) + '.' : dif < 0 ? 'Al cerrar se crea un egreso de reembolso por ' + clp(-dif) + ' que deberá aprobarse.' : ''}</p>` : ''}
 ${r.cerrado_at ? `<p class="small mut">Cerrada por ${esc(pname(r.cerrado_por))} · ${fts(r.cerrado_at)}</p>` : ''}`;
};

MODALS['per-form'] = id => { const p = S.personas.find(x => x.id === id) || { roles: [] };
  return `<h2>${id ? 'Editar persona' : 'Agregar persona'}</h2><form data-f="per" data-id="${esc(id || '')}"><label for="pn">Nombre completo</label><input id="pn" name="nombre" required value="${esc(p.nombre || '')}"><div class="f2"><div><label for="pr">RUT (opcional)</label><input id="pr" name="rut" value="${esc(fmtRut(p.rut))}" placeholder="12.345.678-5"></div><div><label for="pe">Correo para entrar</label><input id="pe" name="email" type="email" value="${esc(p.email || '')}" placeholder="Vacío si firma solo en papel"></div></div><label for="pc">Cargo (opcional)</label><input id="pc" name="cargo" value="${esc(p.cargo || '')}" placeholder="Pastor, diácono, comisión revisora…"><label>Roles</label>${Object.entries(ROLES).map(([k, t]) => `<label class="chk"><input type="checkbox" name="r_${k}" ${p.roles.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}
  ${id ? `<label class="chk" style="margin-top:12px"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> Activo</label>` : ''}<p class="small mut">Si cambias el correo, la cuenta anterior queda desvinculada.</p><button style="margin-top:8px">Guardar</button></form>`; };
MODALS.cfg = () => { const c = S.cfg; return `<h2>Configuración</h2><form data-f="cfg"><label for="ci">Nombre de la iglesia</label><input id="ci" name="iglesia" value="${esc(c.iglesia)}"><div class="f2"><div><label for="crut">RUT de la iglesia</label><input id="crut" name="rut" value="${esc(fmtRut(c.rut))}"></div><div><label for="cs">Saldo inicial según cartola</label><input id="cs" name="saldo" inputmode="numeric" value="${+c.saldo_inicial || 0}"></div><div><label for="cf">Fecha de ese saldo</label><input type="date" id="cf" name="fecha" value="${esc(c.fecha_saldo || '')}"></div><div><label for="cu">Autoaprobar egresos del tesorero hasta</label><input id="cu" name="umbral" inputmode="numeric" value="${+c.umbral_autoaprobacion || 0}"></div><div><label for="cd">Avisar donaciones desde</label><input id="cd" name="udon" inputmode="numeric" value="${+c.umbral_donacion || 0}"></div></div><p class="small mut">El saldo cuenta los movimientos posteriores a la fecha del saldo inicial.</p><button style="margin-top:12px">Guardar configuración</button></form>`; };
MODALS.cats = () => `<h2>Categorías</h2><table><thead><tr><th>Tipo</th><th>Nombre</th><th>Podría ser renta</th><th>Activa</th><th></th></tr></thead><tbody>${S.cats.slice().sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre)).map(c => `<tr><td>${c.tipo}</td><td>${esc(c.nombre)}${c.sistema ? ' <span class="small mut">(sistema)</span>' : ''}</td><td>${c.posible_renta ? 'Sí' : ''}</td><td>${c.activo ? 'Sí' : 'No'}</td><td><button class="lnk" data-a="cat-tog" data-id="${c.id}">${c.activo ? 'Desactivar' : 'Activar'}</button></td></tr>`).join('')}</tbody></table>
 <form data-f="cat" class="card" style="margin-top:14px"><b>Nueva categoría</b><div class="f2"><div><label for="ct">Tipo</label><select id="ct" name="tipo"><option value="egreso">Egreso</option><option value="ingreso">Ingreso</option></select></div><div><label for="cn">Nombre</label><input id="cn" name="nombre" required></div></div><label class="chk"><input type="checkbox" name="renta"> Podría ser renta tributable (arriendos, ventas, intereses)</label><button style="margin-top:10px">Agregar</button></form>`;

MODALS['apo-form'] = id => { const a = S.apor.find(x => x.id === id) || {};
  return `<h2>${id ? 'Editar aportante' : 'Agregar aportante'}</h2><form data-f="apo" data-id="${esc(id || '')}"><label for="on">Nombre completo</label><input id="on" name="nombre" required value="${esc(a.nombre || '')}"><div class="f2"><div><label for="or">RUT</label><input id="or" name="rut" value="${esc(fmtRut(a.rut))}" placeholder="12.345.678-5"></div><div><label for="oe">Correo</label><input id="oe" name="email" type="email" value="${esc(a.email || '')}"></div><div><label for="ot">Teléfono</label><input id="ot" name="tel" value="${esc(a.telefono || '')}"></div></div>
  <h3>Consentimiento</h3><label class="chk"><input type="checkbox" name="cons" ${a.consentimiento ? 'checked' : ''} required> La persona autorizó registrar sus datos y aportes para la tesorería</label><div class="f2"><div><label for="ocf">Fecha</label><input type="date" id="ocf" name="cfecha" value="${esc(a.consentimiento_fecha || hoy())}" required></div><div><label for="ocm">Cómo lo autorizó</label><input id="ocm" name="cmedio" value="${esc(a.consentimiento_medio || '')}" placeholder="Ficha firmada, correo, formulario" required></div></div>${fileIn('adj', 'Ficha o autorización firmada (opcional)')}
  <label for="ono">Notas</label><input id="ono" name="notas" value="${esc(a.notas || '')}">${id ? `<label class="chk" style="margin-top:10px"><input type="checkbox" name="activo" ${a.activo ? 'checked' : ''}> Activo</label>` : ''}<button style="margin-top:12px">Guardar</button></form>`; };
MODALS['aporte-form'] = () => { const act = S.apor.filter(a => a.activo && !a.anonimizado), actas = S.actas.filter(a => a.estado !== 'borrador').slice(0, 30), movs = S.movs.filter(m => m.tipo === 'ingreso' && m.estado === 'registrado' && !m.acta_id).sort(cmpF).slice(0, 40);
  return `<h2>Registrar aporte identificado</h2>${act.length ? `<form data-f="aporte"><div class="f2"><div><label for="xa">Aportante</label><select id="xa" name="apo">${act.map(a => `<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('')}</select></div><div><label for="xt">Tipo</label><select id="xt" name="tipo"><option value="diezmo">Diezmo</option><option value="ofrenda">Ofrenda</option><option value="donacion">Donación</option></select></div><div><label for="xm">Monto</label><input id="xm" name="monto" inputmode="numeric" required></div><div><label for="xf">Fecha</label><input type="date" id="xf" name="fecha" value="${hoy()}" required></div></div>
  <label for="xo">Origen del dinero</label><select id="xo" name="origen"><option value="">Sin vincular</option><optgroup label="Sobre en un acta">${actas.map(a => `<option value="a|${esc(a.id)}">Acta N° ${a.numero} · ${fdate(a.fecha)}</option>`).join('')}</optgroup><optgroup label="Transferencia registrada">${movs.map(m => `<option value="m|${esc(m.id)}">${fdate(m.fecha)} · ${esc(m.descripcion.slice(0, 40))} · ${clp(m.monto)}</option>`).join('')}</optgroup></select><p class="small mut">Vincularlo evita contar dos veces: el sistema no deja identificar más dinero del que entró.</p><button style="margin-top:10px">Registrar</button></form>` : '<p class="note">Primero agrega aportantes con su consentimiento.</p>'}`; };
MODALS.cert = id => { const a = S.apor.find(x => x.id === id); if (!a) return null; const y = S.apoAnio, l = S.aportes.filter(x => x.aportante_id === id && !x.anulado && x.fecha.startsWith(y)).sort((p, q) => p.fecha.localeCompare(q.fecha)); const t = l.reduce((s, x) => s + +x.monto, 0);
  return `<div class="row no-print" style="padding-right:96px"><span class="mut">Vista para imprimir o guardar como PDF</span><button data-a="print">Imprimir</button></div><h2 style="margin-top:12px">Certificado de aportes ${esc(y)}</h2><p>${esc(S.cfg.iglesia)}${S.cfg.rut ? ', RUT ' + esc(fmtRut(S.cfg.rut)) : ''}, certifica que <b>${esc(a.nombre)}</b>${a.rut ? ', RUT ' + esc(fmtRut(a.rut)) : ''}, realizó durante ${esc(y)} los siguientes aportes voluntarios:</p>
  <table><thead><tr><th>Fecha</th><th>Tipo</th><th class="n">Monto</th></tr></thead><tbody>${l.map(x => `<tr><td>${fdate(x.fecha)}</td><td>${x.tipo}</td><td class="n">${clp(x.monto)}</td></tr>`).join('')}<tr><td colspan="2"><b>Total</b></td><td class="n"><b>${clp(t)}</b></td></tr></tbody></table>
  <p class="small" style="margin-top:24px">Emitido el ${fdate(hoy())} por ${esc(me().nombre)}, tesorero. Documento informativo; no constituye certificado de donación con beneficio tributario.</p><p style="margin-top:48px">_____________________________<br>Firma y timbre</p>`; };
MODALS.cartola = () => `<h2>Importar cartola</h2><p>Descarga desde el banco los movimientos de la cuenta en CSV o Excel y súbelos aquí. Las líneas repetidas no se duplican.</p><form data-f="cartola-file"><input type="file" name="f" accept=".csv,.txt,.xls,.xlsx" required><div id="cprev"></div><button id="cbtn" style="margin-top:12px">Leer archivo</button></form>`;

/* ---------- lectura de cartola ---------- */
const parseMonto = v => { if (typeof v === 'number') return Math.round(v); let s = String(v ?? '').trim(); if (!s) return 0; const neg = /^-|\(.*\)|-$/.test(s); s = s.replace(/[^\d,.]/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,]/g, ''); const n = Math.round(parseFloat(s) || 0); return neg ? -n : n; };
const parseFecha = v => { if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate()); if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); } const s = String(v ?? '').trim(); let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]); } m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null; };
function csvRows(text) { const first = text.split(/\r?\n/).find(l => l.trim()) || ''; const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]; const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows.filter(r => r.some(x => String(x).trim())); }
async function leerArchivo(file) {
  if (/\.xlsx?$/i.test(file.name)) { if (!window.XLSX) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el lector de Excel.')); document.head.append(s); });
    const wb = window.XLSX.read(await file.arrayBuffer(), { cellDates: true }); return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }); }
  const buf = await file.arrayBuffer(); let text = new TextDecoder('utf-8').decode(buf); if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); return csvRows(text);
}
const CAMPOS = [['fecha', 'Fecha', /fecha/], ['descripcion', 'Descripción', /descrip|glosa|detalle|concepto|movimiento/], ['documento', 'N° documento', /docum|n[°º]|operaci|serie/], ['cargo', 'Cargos (salidas)', /cargo|giro|d[ée]bito|egreso/], ['abono', 'Abonos (entradas)', /abono|dep[óo]sito|cr[ée]dito|ingreso/], ['monto', 'Monto con signo', /^monto|importe/], ['saldo', 'Saldo', /saldo/]];
function mapear(rows) {
  let hi = rows.findIndex(r => r.some(c => /fecha/i.test(String(c))) && r.some(c => /saldo|monto|cargo|abono|glosa|descrip/i.test(String(c)))); if (hi < 0) hi = 0;
  const head = rows[hi].map(c => String(c).trim()), map = {};
  CAMPOS.forEach(([k, , re]) => { const i = head.findIndex((h, j) => re.test(h.toLowerCase()) && !Object.values(map).includes(j)); if (i >= 0) map[k] = i; });
  return { hi, head, map };
}
function lineasDe(rows, hi, map) {
  const out = [], seen = {};
  for (const r of rows.slice(hi + 1)) {
    const fecha = parseFecha(r[map.fecha]); if (!fecha) continue;
    let monto = map.monto != null ? parseMonto(r[map.monto]) : parseMonto(r[map.abono]) - Math.abs(parseMonto(r[map.cargo]));
    if (!monto) continue;
    const l = { fecha, descripcion: String(r[map.descripcion] ?? '').trim().slice(0, 300), documento: map.documento != null ? String(r[map.documento] ?? '').trim().slice(0, 60) : '', monto, saldo: map.saldo != null && String(r[map.saldo]).trim() !== '' ? parseMonto(r[map.saldo]) : '' };
    const k = [l.fecha, l.descripcion, l.documento, l.monto, l.saldo].join('|'); l.n = seen[k] = (seen[k] ?? -1) + 1; out.push(l);
  }
  return out;
}

/* ---------- acciones ---------- */
const A = {};
A.close = closeM;
A.mipass = () => openM({ k: 'mipass', form: true });
A.authmode = m => { S.authMode = m; draw(); };
A.recargar = async () => { await rpc('vincular_usuario').catch(() => { }); await refresh(); };
A.abrir = async id => { const a = S.adj.find(x => x.id === id); if (!a) return; const w = window.open('', '_blank'); const { data, error } = await sb.storage.from('respaldos').createSignedUrl(a.path, 600); if (error || !data?.signedUrl) { w?.close(); toast('No se pudo abrir el archivo.', true); return; } if (w) w.location = data.signedUrl; else location.href = data.signedUrl; };
A['new-acta'] = () => openM({ k: 'acta-form', form: true });
A['new-mov'] = t => openM({ k: 'mov-form', id: t, form: true });
A['desde-linea'] = lid => { const l = S.cartola.find(x => x.id === lid); openM({ k: 'mov-form', id: (l.monto > 0 ? 'ingreso' : 'egreso') + '|' + lid, form: true }); };
A['new-rend'] = () => openM({ k: 'rend-form', form: true });
A['new-per'] = () => openM({ k: 'per-form', form: true });
A['edit-per'] = id => openM({ k: 'per-form', id, form: true });
A['new-apo'] = () => openM({ k: 'apo-form', form: true });
A['edit-apo'] = id => openM({ k: 'apo-form', id, form: true });
A['new-aporte'] = () => openM({ k: 'aporte-form', form: true });
A.cert = id => openM({ k: 'cert', id });
A.cfg = () => openM({ k: 'cfg', form: true });
A.cats = () => openM({ k: 'cats' });
A['imp-cartola'] = () => openM({ k: 'cartola', form: true });
A.acta = id => openM({ k: 'acta', id }); A.mov = id => openM({ k: 'mov', id }); A.rend = id => openM({ k: 'rend', id });
A.papel = id => openM({ k: 'papel', id, form: true });
A.anular = id => openM({ k: 'motivo', id: 'anular|' + id, form: true });
A.ignorar = id => openM({ k: 'motivo', id: 'ignorar|' + id, form: true });
A['conc-efectivo'] = id => openM({ k: 'motivo', id: 'efectivo|' + id, form: true });
A.anon = id => openM({ k: 'motivo', id: 'anon|' + id, form: true });
A['mes-todo'] = () => { S.f.mes = ''; draw(); };
A.print = () => window.print();
A.firmar = id => run(() => rpc('firmar_acta', { p_acta: id }), 'Firma registrada');
A.revisar = id => run(() => rpc('revisar_acta', { p_acta: id }), 'Acta marcada como revisada');
A.conc = v => { const [m, l] = v.split('|'); run(() => rpc('conciliar', { p_mov: m, p_linea: l }), 'Conciliado'); };
A['conc-acta'] = v => { const [a, l] = v.split('|'); run(() => rpc('conciliar_acta', { p_acta: a, p_linea: l }), 'Depósito conciliado'); };
A.desconc = id => run(() => rpc('desconciliar', { p_mov: id }), 'Conciliación quitada');
A.presentar = id => run(() => rpc('presentar_rendicion', { p_rend: id }), 'Rendición presentada');
A.cerrar = v => { const [id, ok] = v.split('|'); run(() => rpc('cerrar_rendicion', { p_rend: id, p_aprobar: ok === '1' }), ok === '1' ? 'Rendición cerrada' : 'Rendición devuelta'); };
A['cat-tog'] = id => { const c = S.cats.find(x => x.id === +id); run(() => rpc('guardar_categoria', { p_id: c.id, p_tipo: c.tipo, p_nombre: c.nombre, p_renta: c.posible_renta, p_activo: !c.activo })); };
A.verificar = () => run(async () => { const [r] = await rpc('verificar_bitacora'); openM({ k: 'txt', id: `<h2>Verificación de la bitácora</h2><p class="note ${r.intacta ? 'ok' : ''}">${r.intacta ? `Los ${r.registros} registros están intactos: ninguno fue alterado después de escribirse.` : `Se detectó una alteración desde el registro N° ${r.primer_error}. Avisa al pastor o revisor.`}</p>`, form: true }); });
A.csv = () => { const r = periodo(S.rep), q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'; const txt = '﻿' + ['fecha;tipo;categoria;descripcion;medio;documento;monto;estado;conciliado;registrado_por;aprobado_por', ...r.l.slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).map(m => [m.fecha, m.tipo, cat(m.categoria_id).nombre, m.descripcion, m.medio, m.documento, signed(m), m.estado, m.conciliado ? 'si' : 'no', pname(m.created_by), m.aprobacion_auto ? 'automático' : pname(m.aprobado_por)].map(q).join(';'))].join('\r\n'); bajar(txt, `tesoreria-${S.rep}.csv`, 'text/csv'); };
A.respaldo = () => { const d = { exportado: new Date().toISOString(), config: S.cfg, personas: S.personas, categorias: S.cats, presupuestos: S.pres, actas: S.actas, acta_firmas: S.firmas, movimientos: S.movs, rendiciones: S.rends, rendicion_gastos: S.gastos, adjuntos: S.adj, cartola_lineas: S.cartola, aportantes: S.apor, aportes: S.aportes }; bajar(JSON.stringify(d, null, 1), `respaldo-tesoreria-${hoy()}.json`, 'application/json'); toast('Respaldo descargado. Guárdalo en un lugar seguro: contiene datos personales.'); };
function bajar(txt, name, type) { const u = URL.createObjectURL(new Blob([txt], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }

/* ---------- formularios ---------- */
const F = {};
F.auth = (f, mode) => run(async () => {
  const e = f.e.value.trim().toLowerCase();
  if (mode === 'reset') { const { error } = await sb.auth.resetPasswordForEmail(e, { redirectTo: location.origin + location.pathname }); if (error) throw error; toast('Si el correo existe, te llegó un enlace para cambiar la contraseña.'); return; }
  const { error } = await sb.auth.signInWithPassword({ email: e, password: f.p.value }); if (error) throw new Error(/Invalid login/i.test(error.message) ? 'Correo o contraseña incorrectos.' : /not confirmed/i.test(error.message) ? 'Confirma tu correo antes de entrar.' : error.message);
});
F.newpass = f => run(async () => { const { error } = await sb.auth.updateUser({ password: f.p.value }); if (error) throw error; S.recovery = false; closeM(); }, 'Contraseña actualizada');
F.init = f => run(() => rpc('inicializar', { p_nombre: f.n.value, p_rut: f.r.value }), 'Listo, quedaste como tesorero');
F.acta = f => run(async () => {
  const r = calcActa(); if (!r.t) throw new Error('Ingresa el conteo de billetes y monedas.'); if (r.t !== r.ds) throw new Error('El desglose no cuadra con el total contado.');
  const den = {}; DENOM.forEach(d => { const n = num(f['d' + d].value); if (n) den[d] = n; });
  const id = await rpc('crear_acta', { p_fecha: f.fecha.value, p_culto: f.culto.value, p_den: den, p_diezmos: num(f.diezmos.value), p_ofrenda: num(f.ofrenda.value), p_especial: num(f.especial.value), p_motivo: f.motivo.value, p_obs: f.obs.value });
  await subir(f.adj, 'acta', id); S.modal = { k: 'acta', id };
}, 'Acta guardada. Ahora deben firmar dos contadores.');
F.adj = f => { const [ent, id] = f.dataset.id.split('|'); return run(async () => { if (!f.adj.files.length) throw new Error('Elige un archivo.'); await subir(f.adj, ent, id); }, 'Respaldo subido'); };
F.papel = f => { const id = f.dataset.id; return run(async () => { await rpc('firmar_acta_papel', { p_acta: id, p_persona: f.pid.value }); await subir(f.adj, 'acta', id); S.modal = { k: 'acta', id }; }, 'Firma registrada'); };
F.dep = f => { const id = f.dataset.id; return run(async () => { await rpc('depositar_acta', { p_acta: id, p_fecha: f.fecha.value, p_monto: num(f.monto.value), p_comprobante: f.ref.value }); await subir(f.adj, 'deposito', id); }, 'Depósito registrado e ingresos creados'); };
F.mov = f => { const [tipo, lid] = f.dataset.id.split('|'); return run(async () => {
  const id = await rpc('crear_movimiento', { p_tipo: tipo, p_fecha: f.fecha.value, p_monto: num(f.monto.value), p_categoria: +f.cat.value, p_desc: f.desc.value, p_medio: f.medio.value, p_benef: f.benef.value, p_doc: f.doc.value, p_solicitado: tipo === 'egreso' ? f.sol.value : null, p_cartola: lid || null });
  await subir(f.adj, 'movimiento', id); closeM(); }, tipo === 'ingreso' ? 'Ingreso registrado' : lid ? 'Egreso registrado y conciliado; queda por aprobar' : 'Egreso enviado a aprobación'); };
F.aprob = (f, ev) => run(() => rpc('aprobar_egreso', { p_mov: f.dataset.id, p_aprobar: ev.submitter?.value !== '0', p_nota: f.nota.value }), 'Listo');
F.motivo = f => { const [k, id] = f.dataset.id.split('|'), m = f.motivo.value; const fn = { anular: ['anular_movimiento', { p_mov: id, p_motivo: m }], ignorar: ['ignorar_linea', { p_linea: id, p_nota: m }], efectivo: ['conciliar_sin_cartola', { p_mov: id, p_nota: m }], anon: ['anonimizar_aportante', { p_id: id, p_motivo: m }] }[k];
  return run(async () => { await rpc(...fn); closeM(); }, 'Hecho'); };
F.rend = f => run(async () => { const id = await rpc('crear_rendicion', { p_fecha: f.fecha.value, p_responsable: f.resp.value, p_proposito: f.prop.value, p_monto: num(f.monto.value), p_medio: f.medio.value }); S.modal = { k: 'rend', id }; }, 'Fondo registrado; el egreso queda por aprobar');
F.gasto = f => run(async () => { const id = await rpc('agregar_gasto', { p_rend: f.dataset.id, p_fecha: f.fecha.value, p_desc: f.desc.value, p_monto: num(f.monto.value) }); await subir(f.adj, 'gasto', id); }, 'Gasto agregado');
F.per = f => run(async () => { const roles = Object.keys(ROLES).filter(k => f['r_' + k].checked); if (!roles.length) throw new Error('Elige al menos un rol.');
  await rpc('guardar_persona', { p_id: f.dataset.id || null, p_nombre: f.nombre.value, p_rut: f.rut.value, p_email: f.email.value, p_roles: roles, p_cargo: f.cargo.value, p_activo: f.activo ? f.activo.checked : true }); closeM(); }, 'Equipo actualizado');
F.cfg = f => run(async () => { await rpc('guardar_config', { p_iglesia: f.iglesia.value, p_rut: f.rut.value, p_saldo: num(f.saldo.value), p_fecha: f.fecha.value || null, p_umbral: num(f.umbral.value), p_umbral_donacion: num(f.udon.value) }); closeM(); }, 'Configuración guardada');
F.cat = f => run(() => rpc('guardar_categoria', { p_id: null, p_tipo: f.tipo.value, p_nombre: f.nombre.value, p_renta: f.renta.checked, p_activo: true }), 'Categoría agregada');
F.apo = f => run(async () => { const id = await rpc('guardar_aportante', { p_id: f.dataset.id || null, p_nombre: f.nombre.value, p_rut: f.rut.value, p_email: f.email.value, p_telefono: f.tel.value, p_consentimiento: f.cons.checked, p_fecha: f.cfecha.value, p_medio: f.cmedio.value, p_notas: f.notas.value, p_activo: f.activo ? f.activo.checked : true }); await subir(f.adj, 'aportante', id); closeM(); }, 'Aportante guardado');
F.aporte = f => { const [t, oid] = (f.origen.value || '|').split('|'); return run(async () => { await rpc('registrar_aporte', { p_aportante: f.apo.value, p_fecha: f.fecha.value, p_monto: num(f.monto.value), p_tipo: f.tipo.value, p_acta: t === 'a' ? oid : null, p_mov: t === 'm' ? oid : null }); closeM(); }, 'Aporte registrado'); };
F['cartola-file'] = async f => {
  try {
    if (!S.cimp) { const rows = await leerArchivo(f.f.files[0]); const { hi, head, map } = mapear(rows); S.cimp = { rows, hi, head, map }; }
    const c = S.cimp; c.map = {}; CAMPOS.forEach(([k]) => { const s = f['m_' + k]; if (s && s.value !== '') c.map[k] = +s.value; else if (!s) c.map = mapear(c.rows).map; });
    if (f.dataset.ready === '1') { const ls = lineasDe(c.rows, c.hi, c.map); if (!ls.length) throw new Error('No encontré líneas válidas con esas columnas.'); S.cimp = null;
      await run(async () => { const n = await rpc('importar_cartola', { p_lineas: ls }); closeM(); toast(`${n} líneas nuevas importadas${ls.length - n ? ', ' + (ls.length - n) + ' ya existían' : ''}.`); }); return; }
    const ls = lineasDe(c.rows, c.hi, c.map);
    $('#cprev').innerHTML = `<h3>Revisa las columnas</h3><div class="f2">${CAMPOS.map(([k, t]) => `<div><label>${t}</label><select name="m_${k}"><option value="">—</option>${c.head.map((h, i) => `<option value="${i}" ${c.map[k] === i ? 'selected' : ''}>${esc(h || 'Columna ' + (i + 1))}</option>`).join('')}</select></div>`).join('')}</div>
     <p class="small mut">Usa Cargos y Abonos si el banco los separa, o Monto con signo si viene en una sola columna.</p><p><b>${ls.length}</b> líneas reconocidas${ls.length ? `: de ${fdate(ls[ls.length - 1].fecha)} a ${fdate(ls[0].fecha)}` : ''}.</p>
     <table class="small"><tbody>${ls.slice(0, 6).map(l => `<tr><td class="d">${fdate(l.fecha)}</td><td>${esc(l.descripcion)}</td><td class="n">${sclp(l.monto)}</td></tr>`).join('')}</tbody></table>`;
    f.dataset.ready = '1'; $('#cbtn').textContent = 'Importar ' + ls.length + ' líneas'; f.f.required = false;
  } catch (e) { toast(errMsg(e), true); }
};

/* ---------- eventos ---------- */
document.addEventListener('click', e => { if (e.target.id === 'ov') { closeM(); return; } const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; e.preventDefault(); A[b.dataset.a]?.(b.dataset.id, b); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; F[f.dataset.f]?.(f, f.dataset.f === 'auth' ? f.dataset.id : e); });
document.addEventListener('input', e => { const t = e.target; if (t.closest('form[data-f=acta]')) calcActa(); if (t.dataset.flt && t.tagName === 'INPUT') { S.f[t.dataset.flt] = t.value; draw(); } if (t.dataset.rep && t.value) { S.rep = t.value; draw(); } });
document.addEventListener('change', e => { const t = e.target; if (t.dataset.flt && t.tagName === 'SELECT') { S.f[t.dataset.flt] = t.value; draw(); } if (t.dataset.pry) { S.anioP = t.value; draw(); } if (t.dataset.apy) { S.apoAnio = t.value; draw(); }
  if (t.dataset.pres) { const v = num(t.value); run(() => rpc('guardar_presupuesto', { p_anio: +S.anioP, p_categoria: +t.dataset.pres, p_monto: v }), 'Presupuesto guardado'); }
  if (t.name === 'f' && t.closest('form[data-f=cartola-file]')) { S.cimp = null; const f = t.form; f.dataset.ready = ''; $('#cprev').innerHTML = ''; $('#cbtn').textContent = 'Leer archivo'; } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.modal) closeM(); });
addEventListener('hashchange', () => { closeM(); draw(); scrollTo(0, 0); });
$('#salir').addEventListener('click', async () => { await sb.auth.signOut(); });

/* ---------- sesión ---------- */
let lastUser = null;
sb.auth.onAuthStateChange((ev, session) => {
  S.session = session;
  if (ev === 'PASSWORD_RECOVERY') S.recovery = true;
  const uid = session?.user?.id || null;
  if (uid === lastUser && ev !== 'SIGNED_IN') { draw(); return; }
  lastUser = uid;
  if (!session) { Object.assign(S, { loaded: false, personas: [] }); draw(); return; }
  setTimeout(async () => { try { await rpc('vincular_usuario'); } catch { } await refresh(); }, 0);
});
draw();

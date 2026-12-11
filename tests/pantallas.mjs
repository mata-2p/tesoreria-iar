// Prueba de humo de la pantalla (correr: npm install --no-save --prefix tests jsdom@26.1.0 && node tests/pantallas.mjs).
// Carga web/app.js en jsdom con un cliente de Supabase simulado y revisa lo que ve cada rol. Las reglas de verdad las prueba la base (aceptacion.sql).
import { JSDOM } from 'jsdom';
import fs from 'fs';
const WEB = new URL('../web/', import.meta.url).pathname;
const html = fs.readFileSync(WEB + 'index.html', 'utf8').replace(/<script[^]*?<\/script>/g, '');
let src = fs.readFileSync(WEB + 'app.js', 'utf8').replace(/^import .*config\.js';$/m, "const SUPABASE_URL='x', SUPABASE_ANON_KEY='y';");
src += '\nwindow.__t = { S, draw, openM, closeM, renderModal, MODALS, V, A, F, recargar };';
const uid = 'u-yo', hoy = new Date().toISOString().slice(0, 10);
function fixture(roles) {
  const yo = { id: 'p-yo', user_id: uid, nombre: 'Ana Prueba', roles, activo: true, tipo: 'persona', consentimiento: true, email: 'a@x.cl' };
  const otro = { id: 'p-otro', user_id: 'u-otro', nombre: 'Beto Otro', roles: ['contador', 'tesorero'], activo: true, tipo: 'persona', consentimiento: true };
  const ve = !(roles.length === 1 && roles[0] === 'contador');
  const conteos = [{ id: 'c-mio', folio: 2, fecha: hoy, reunion: 'Culto domingo', hubo_ofrenda: true, efectivo: 1000, transferencias: 0, destino: 'general', estado: 'por_confirmar', contador1_id: 'p-yo', contador1_at: hoy, fondo_id: 1 }];
  const movs = [{ id: 'm1', folio: 1, fecha: '2026-09-15', tipo: 'ingreso', monto: 5000, fondo_id: 1, fondo: 'General', estado: 'vigente', origen: 'importado', created_by: 'p-otro', con_respaldo: true, glosa: 'Hist' },
                { id: 'm0', folio: 0, fecha: '2026-08-31', tipo: 'ingreso', monto: 100, fondo_id: 1, fondo: 'General', estado: 'vigente', origen: 'apertura', created_by: 'p-otro', con_respaldo: true, glosa: 'Saldo de apertura' }];
  const tables = { config: [{ nombre: 'IAR', fecha_inicio: '2026-10-01', historia_cerrada: false }], personas: ve ? [yo, otro] : [yo], fondos: [{ id: 1, nombre: 'General', activo: true }],
    custodias: [{ id: 1, nombre: 'Caja', tipo: 'caja', activo: true }], categorias: [], conteos, v_movimientos: ve ? movs : [], arqueos: [], anulaciones: [], adjuntos: [] };
  const rpcs = { conteos_por_confirmar: [{ id: 'c-otro', folio: 3, fecha: hoy, reunion: 'Culto jueves', hubo_ofrenda: true, destino: 'general', contador1_id: 'p-otro', contador1_at: hoy, fondo_id: 1 }],
    arqueos_por_confirmar: [{ id: 'a1', folio: 1, fecha: hoy, custodia_id: 1, contado: 9000, persona1_id: 'p-otro', estado: 'por_confirmar' }], equipo: [{ id: 'p-otro', nombre: 'Beto Otro' }],
    estado_cuenta: { persona: 'Ana Prueba', compromisos: [{ fondo: 'Templo', cuota: 10000, periodicidad: 'mensual', inicio: '2026-01-01', esperado: 120000, pagado: 50000 }], recibos: [] }, mis_entregas: [],
    revisar_historia: { filas: 3, nuevas: 2, repetidas: 1, total_errores: 1, errores: [{ fila: 3, mensaje: 'Fila 3: monto vacío' }], fondos: [{ fondo: 'General', filas: 2, ingresos: 3000, egresos: 1000, neto: 2000, desde: '2026-09-01', hasta: '2026-09-30' }] } };
  return { tables, rpcs };
}
async function correr(roles) {
  const fx = fixture(roles), errores = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.onerror = e => errores.push(String(e));
  w.addEventListener('error', e => errores.push(e.message));
  const froms = [];
  const q = (t) => { froms.push(t); const b = new Proxy({}, { get: (_, k) => k === 'then' ? (ok) => ok({ data: t === 'config' ? fx.tables.config[0] : (fx.tables[t] || []), error: null }) : () => b }); return b; };
  let cb;
  w.supabase = { createClient: () => ({
    auth: { onAuthStateChange: f => { cb = f; }, mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }) }, signOut: async () => { } },
    rpc: async (fn) => ({ data: fn in fx.rpcs ? fx.rpcs[fn] : null, error: null }), from: q, storage: { from: () => ({}) } }) };
  w.confirm = () => true; w.scrollTo = () => { };
  w.eval(src);
  cb('SIGNED_IN', { user: { id: uid, email: 'a@x.cl' } });
  await new Promise(r => setTimeout(r, 300));
  const t = w.__t, out = {};
  for (const [k] of (await import('node:util')).inspect ? [] : []) { }
  const vistas = [], grupos = [...w.document.querySelectorAll('#nav a')].map(a => a.getAttribute('href').slice(1));
  for (const g of grupos) { w.location.hash = g; t.draw(); for (const a of [g, ...[...w.document.querySelectorAll('#sub a')].map(a => a.getAttribute('href').slice(1))]) if (!vistas.includes(a)) vistas.push(a); }
  for (const v of vistas) { w.location.hash = v; t.draw(); out[v] = w.document.querySelector('#view').textContent.length; }
  return { t, w, errores, vistas, grupos, out, froms };
}
const check = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// contador solo
{
  const { t, w, errores, vistas } = await correr(['contador']);
  check(JSON.stringify(vistas) === '["inicio","ofrendas","cuenta"]', 'D6 el contador ve tres pestañas: ' + vistas.join(', '));
  w.location.hash = 'inicio'; t.draw(); const tx = w.document.querySelector('#view').textContent;
  check(tx.includes('Contar ofrenda') && tx.includes('Culto jueves') && tx.includes('Confirmar mi conteo') && !tx.includes('Dónde está el dinero'), 'D6 inicio del contador: contar y confirmar, sin saldos');
  check(tx.includes('Caja') && tx.includes('Confirmar como segunda persona'), 'S9 el contador ve el arqueo por firmar sin saldo');
  t.openM({ k: 'conteo', id: 'c-otro' }); const md = w.document.querySelector('#md').textContent;
  check(md.includes('•••') && md.includes('Tu conteo'), 'S8 el conteo de otra persona se ve ciego y pide el propio');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
// tesorero y aprobador
{
  const { t, w, errores, vistas } = await correr(['tesorero', 'aprobador', 'contador']);
  check(vistas.includes('libro') && vistas.includes('aprobar'), 'el tesorero sigue con todas sus pestañas');
  w.location.hash = 'ofrendas'; t.draw(); const tx = w.document.querySelector('#view').textContent;
  check(tx.includes('Culto jueves') && tx.includes('•••'), 'S8 el tesorero ve el conteo ajeno por confirmar, ciego');
  w.location.hash = 'aprobar'; t.draw();
  check(w.document.querySelector('#view').textContent.includes('Carga inicial por revisar'), 'S3 Por aprobar muestra la carga inicial para cerrar');
  t.openM({ k: 'cerrar-historia' }); let md = w.document.querySelector('#md').textContent;
  check(md.includes('Escribe CERRAR') && md.includes('General'), 'D10 el cierre pide confirmación escrita y muestra el saldo por fondo');
  t.openM({ k: 'historia' }); t.S.modal.rev = fx_rev(); t.S.modal.archivo = 'h.xlsx'; t.renderModal(true); md = w.document.querySelector('#md').textContent;
  check(md.includes('1 fila(s) con error') && md.includes('monto vacío') && !md.includes('Importar 2'), 'D10 con errores no ofrece importar');
  t.S.modal.rev = { ...fx_rev(), total_errores: 0, errores: [] }; t.renderModal(true); md = w.document.querySelector('#md').textContent;
  check(md.includes('Importar 2 movimientos') && md.includes('$2.000'), 'D10 sin errores muestra totales y el botón de importar');
  t.openM({ k: 'apertura' }); md = w.document.querySelector('#md').innerHTML;
  check(md.includes('value="2026-09-14"') && md.includes('Ya hay historia importada'), 'S2 la apertura sugiere el día antes de la historia y avisa');
  t.openM({ k: 'roles', id: 'p-yo' }); md = w.document.querySelector('#md').innerHTML;
  check(md.includes('no agregártelos') && md.includes('disabled'), 'S3 en sus propios roles no puede marcar roles nuevos');
  w.localStorage.setItem('tes-rechazados', JSON.stringify([{ fn: 'registrar_recibo', args: { p_monto: 5000, p_fecha: '2026-12-01' }, etiqueta: 'Recibo de prueba', at: hoy, error: 'Mes cerrado', rechazado_at: hoy }]));
  t.draw(); check(w.document.querySelector('#net').textContent.includes('rechazados'), 'S11 aviso visible de registros rechazados');
  t.openM({ k: 'rechazados' }); md = w.document.querySelector('#md').textContent;
  check(md.includes('Recibo de prueba') && md.includes('Mes cerrado') && md.includes('Volver a intentar'), 'S11 lista de rechazados con motivo y acciones');
  const c = JSON.parse(w.localStorage.getItem('tes-cache')); 
  check(c && !c.personas.some(p => p.email) && c.personas.every(p => p.id === 'p-yo' || !p.roles.length), 'S13 la copia local no guarda correos ni roles ajenos');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
function fx_rev() { return { filas: 3, nuevas: 2, repetidas: 1, total_errores: 1, errores: [{ fila: 3, mensaje: 'Fila 3: monto vacío' }], fondos: [{ fondo: 'General', filas: 2, ingresos: 3000, egresos: 1000, neto: 2000, desde: '2026-09-01', hasta: '2026-09-30' }] }; }
// diseño y usabilidad (tramo 3)
{
  const { t, w, errores, vistas, grupos, froms } = await correr(['tesorero', 'aprobador', 'contador', 'receptor']);
  const d = w.document, txt = sel => d.querySelector(sel).textContent;
  check(grupos.length <= 5 && vistas.length >= 12, `D2 la fila principal tiene ${grupos.length} grupos y lleva a ${vistas.length} pantallas`);
  w.location.hash = 'saldos'; t.draw();
  check(txt('#nav .on').startsWith('Libro') && txt('#sub').includes('Saldos y arqueo') && d.querySelector('#sub [aria-current=page]')?.getAttribute('href') === '#saldos', 'D2 Saldos queda dentro de Libro con su segunda fila');
  check(d.querySelector('#hero').innerHTML === '' && txt('#who') === 'Ana', 'D1 fuera de Inicio no hay saldos grandes y la cabecera muestra solo el nombre');
  w.location.hash = 'inicio'; t.draw(); check(d.querySelector('#hero').innerHTML.includes('Saldo General'), 'D1 los saldos siguen en Inicio');
  w.location.hash = 'libro'; t.draw();
  check(txt('#view').includes('0 movimientos de') && txt('#view').includes('Ver todos los meses'), 'D4 el libro abre en el mes actual');
  t.A['libro-todo'](); check(txt('#view').includes('2 movimientos') && !txt('#view').includes('Ver todos los meses'), 'D4 un toque muestra todos los meses');
  t.S.movs = Array.from({ length: 150 }, (_, i) => ({ id: 'x' + i, folio: 200 - i, fecha: hoy, tipo: 'ingreso', monto: 1, fondo_id: 1, fondo: 'General', estado: 'vigente', con_respaldo: true, glosa: 'g' }));
  t.draw(); check(d.querySelectorAll('#view tbody tr').length === 100 && txt('#view').includes('Mostrar 50 más'), 'D4 el libro muestra 100 filas y ofrece el resto');
  t.A['libro-mas'](); check(d.querySelectorAll('#view tbody tr').length === 150, 'D4 Mostrar más agrega las filas que faltan');
  froms.length = 0; await t.recargar(new Set(['aprobar_movimiento']));
  check(froms.includes('v_movimientos') && !froms.includes('personas') && !froms.includes('config'), 'D5 aprobar un movimiento recarga solo los movimientos y lo que depende de ellos');
  froms.length = 0; await t.recargar(new Set(['guardar_config'])); check(froms.includes('config') && froms.includes('personas'), 'D5 lo que no está en la lista recarga todo');
  w.localStorage.setItem('tes-ult-custodia', '1'); t.openM({ k: 'recibo-nuevo' });
  const f = d.querySelector('#md form'); check(f.elements.custodia.value === '1', 'D7 el recibo recuerda la última custodia');
  const qi = d.querySelector('#rb-q'); qi.value = 'bet'; qi.dispatchEvent(new w.Event('input', { bubbles: true }));
  check(d.querySelector('#md form').elements.persona.value === 'p-otro', 'D7 escribir parte del nombre elige a la persona');
  t.openM({ k: 'mov-nuevo' }); const md = d.querySelector('#md');
  check(md.querySelector('details summary')?.textContent.includes('Datos del documento'), 'D8 los datos del documento van plegados');
  const sueltas = [...md.querySelectorAll('label')].filter(l => !l.querySelector('input,select,textarea') && (!l.htmlFor || !d.getElementById(l.htmlFor)));
  check(!sueltas.length && md.getAttribute('aria-labelledby') === 'md-t' && d.getElementById('md-t')?.tagName === 'H2', 'D11 cada etiqueta del formulario apunta a su campo y el diálogo tiene nombre ' + sueltas.map(l => l.textContent).join(', '));
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
{
  const { t, w, errores } = await correr(['admin', 'revisor']);
  w.location.hash = 'inicio'; t.draw(); const tx = w.document.querySelector('#view').textContent;
  check(tx.includes('Para dejar lista la tesorería') && tx.includes('pasos hechos') && tx.includes('Un aprobador que no sea el tesorero'), 'D12 el administrador ve la lista de pasos pendientes');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
{
  const { t, w, errores, vistas } = await correr([]);
  w.location.hash = 'mios'; t.draw(); const tx = w.document.querySelector('#view').textContent;
  check(vistas.join() === 'mios,cuenta' && tx.includes('$50.000') && tx.includes('$10.000 mensual') && !/Diferencia|Esperado/.test(tx), 'D9 el aportante ve lo aportado y su compromiso, sin saldo en contra');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
{
  const { t, w } = await correr(['admin', 'tesorero', 'aprobador', 'contador', 'receptor']);
  const d = w.document, malas = [];
  for (const k of ['conteo-nuevo', 'recibo-nuevo', 'mov-nuevo', 'persona-nueva', 'oblig-nueva', 'custodia', 'categoria', 'arqueo-nuevo', 'apertura', 'historia', 'acuerdo-nuevo', 'roles']) {
    if (!t.MODALS[k]) continue;
    try { t.openM({ k, id: k === 'roles' ? 'p-yo' : null }); } catch { continue; }
    [...d.querySelectorAll('#md label')].filter(l => !l.querySelector('input,select,textarea') && (!l.htmlFor || !d.getElementById(l.htmlFor))).forEach(l => malas.push(k + ': ' + l.textContent.trim()));
  }
  check(!malas.length, 'D11 los formularios principales no tienen etiquetas sueltas ' + malas.join(' | '));
}

// Prueba de humo de la pantalla (correr: npm install --no-save --prefix tests jsdom@26.1.0 && node tests/pantallas.mjs).
// Carga web/app.js en jsdom con un cliente de Supabase simulado y revisa lo que ve cada rol. Las reglas de verdad las prueba la base (aceptacion.sql).
import { JSDOM } from 'jsdom';
import fs from 'fs';
const WEB = new URL('../web/', import.meta.url).pathname;
const html = fs.readFileSync(WEB + 'index.html', 'utf8').replace(/<script[^]*?<\/script>/g, '');
// La app es un módulo con tres importaciones. Aquí se carga como texto: config.js se cambia por valores de prueba
// y los módulos propios van dentro de una función, para que sus nombres no choquen con los de app.js.
// Cada módulo propio (validar.js, guia.js, recorrido.js, iconos.js, listas.js, controles.js, comprobantes.js, cartola.js) va dentro de una función que devuelve lo que exporta.
// Si un módulo usa otro (cartola.js usa validar.js), toma el que ya se cargó antes, como en el navegador.
const nom = archivo => 'M_' + archivo.replace(/\W/g, '_');
const modulo = (src, archivo) => {
  const txt = fs.readFileSync(WEB + archivo, 'utf8').replace(/^import \{([^}]*)\} from '\.\/([\w.-]+)';$/gm, (_, n, de) => `const {${n}} = ${nom(de)};`), exp = [...txt.matchAll(/^export (?:const|function|class) (\w+)/gm)].map(m => m[1]);
  return src.replace(new RegExp(`^import \\{([^}]*)\\} from '\\.\\/${archivo.replace('.', '\\.')}';$`, 'm'), (_, n) => `const ${nom(archivo)} = (() => { ${txt.replace(/^export /gm, '')}\nreturn { ${exp.join(', ')} }; })(); const {${n}} = ${nom(archivo)};`);
};
let src = fs.readFileSync(WEB + 'app.js', 'utf8')
  .replace(/^import \* as CFG from '\.\/config\.js';$/m, "const CFG = { SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'y' };");
src = ['validar.js', 'guia.js', 'recorrido.js', 'iconos.js', 'listas.js', 'controles.js', 'comprobantes.js', 'cartola.js'].reduce(modulo, src);
if (/^import /m.test(src)) throw new Error('app.js tiene una importación que esta prueba no sabe cargar');
src += '\nwindow.__t = { S, draw, openM, closeM, renderModal, MODALS, V, A, F, recargar, toast };';
const uid = 'u-yo', hoy = new Date().toISOString().slice(0, 10);
const { AVISO_DATOS } = await import('../web/guia.js');
function fixture(roles, conMetas = false) {
  const yo = { id: 'p-yo', user_id: uid, nombre: 'Ana Prueba', roles, activo: true, tipo: 'persona', consentimiento: true, email: 'a@x.cl' };
  const otro = { id: 'p-otro', user_id: 'u-otro', nombre: 'Beto Otro', roles: ['contador', 'tesorero'], activo: true, tipo: 'persona', consentimiento: true };
  const ve = !(roles.length === 1 && roles[0] === 'contador');
  const conteos = [{ id: 'c-mio', folio: 2, fecha: hoy, reunion: 'Culto domingo', hubo_ofrenda: true, efectivo: 1000, transferencias: 0, destino: 'general', estado: 'por_confirmar', contador1_id: 'p-yo', contador1_at: hoy, fondo_id: 1 }];
  const movs = [{ id: 'm1', folio: 1, fecha: '2026-09-15', tipo: 'ingreso', monto: 5000, fondo_id: 1, fondo: 'General', estado: 'vigente', origen: 'importado', created_by: 'p-otro', con_respaldo: true, glosa: 'Hist' },
                { id: 'm0', folio: 0, fecha: '2026-08-31', tipo: 'ingreso', monto: 100, fondo_id: 1, fondo: 'General', estado: 'vigente', origen: 'apertura', created_by: 'p-otro', con_respaldo: true, glosa: 'Saldo de apertura' }];
  const tables = { config: [{ nombre: 'IAR', fecha_inicio: '2026-10-01', historia_cerrada: false }], personas: ve ? [yo, otro] : [yo], fondos: [{ id: 1, nombre: 'General', activo: true }],
    custodias: [{ id: 1, nombre: 'Caja', tipo: 'caja', activo: true }], categorias: [], conteos, v_movimientos: ve ? movs : [], arqueos: [], anulaciones: [], adjuntos: [],
    consentimientos: [{ persona_id: 'p-yo', version: AVISO_DATOS.version, decision: 'acepta', created_at: hoy + 'T12:00:00-03:00' }] };
  const metaT = { id: 'me-1', nombre: 'Pagar la hipoteca', tipo: 'deuda', mostrar: 'porcentaje', desde: null, hasta: '2030-12-31', pct: 12.5, pct_tramite: 2.5, cumplida: false, cuotas: { total: 8, pagadas: 1, vencidas: 0 },
    proxima: { numero: 2, vencimiento: '2027-01-05', monto: 125000, pagado: 0 }, ultimo_pago: hoy, total: 1000000, avance: 125000, en_tramite: 25000, falta: 875000, pagos: 1, pagado_en_dinero: 150000,
    visible: 'miembros', activa: true, notas: null, obligacion_id: 'ob-1', fondo_id: null, monto_meta: null };
  const metaP = (({ total, avance, en_tramite, falta, pagos, pagado_en_dinero, visible, activa, notas, obligacion_id, fondo_id, monto_meta, ...x }) => ({ ...x, proxima: { numero: 2, vencimiento: '2027-01-05' } }))(metaT);
  if (ve) Object.assign(tables, { obligaciones: [{ id: 'ob-1', tipo: 'hipoteca', nombre: 'Hipoteca del templo', acreedor: 'Banco', fondo_id: 1, monto: 1000000, inicio: '2026-10-01', dia_pago: 5, activa: true },
    { id: 'ob-2', tipo: 'prestamo', nombre: 'Préstamo interno', acreedor: 'Hermano Ejemplo', fondo_id: 1, monto: 300000, inicio: '2026-12-01', dia_pago: null, activa: true }],
    bienes: [{ id: 'bi-1', folio: 1, nombre: 'Mesa de sonido', categoria: 'sonido', cantidad: 1, ubicacion: 'Templo', responsable_id: 'p-otro', fecha_adquisicion: '2026-11-02', valor: 450000, origen: 'compra', movimiento_id: null, estado: 'bueno', notas: null, baja_fecha: null, baja_motivo: null, baja_por: null },
             { id: 'bi-2', folio: 2, nombre: 'Sillas plásticas', categoria: 'mobiliario', cantidad: 40, ubicacion: 'Salón', responsable_id: null, fecha_adquisicion: '2026-10-01', valor: null, origen: 'donacion', movimiento_id: null, estado: 'malo', notas: null, baja_fecha: '2026-12-10', baja_motivo: 'Se rompieron con el uso', baja_por: 'p-yo' }] });
  const tes = roles.some(r => ['admin', 'tesorero', 'receptor', 'secretario', 'aprobador', 'revisor'].includes(r));   // quien no es de tesorería recibe solo lo publicado
  const rpcs = { avance_metas: conMetas ? { al: new Date().toISOString(), metas: tes ? [metaT] : [metaP] } : null, metas_publicas: { iglesia: 'IAR', al: new Date().toISOString(), metas: [metaP] }, conteos_por_confirmar: [{ id: 'c-otro', folio: 3, fecha: hoy, reunion: 'Culto jueves', hubo_ofrenda: true, destino: 'general', contador1_id: 'p-otro', contador1_at: hoy, fondo_id: 1 }],
    arqueos_por_confirmar: [{ id: 'a1', folio: 1, fecha: hoy, custodia_id: 1, contado: 9000, persona1_id: 'p-otro', estado: 'por_confirmar' }], equipo: [{ id: 'p-otro', nombre: 'Beto Otro' }],
    version_esquema: 20261227,
    balance_anual: { anio: 2026, iglesia: 'IAR', desde: '2026-01-01', hasta: hoy, generado_at: hoy, fondos: [{ fondo: 'General', inicial: 1000, entradas: 5000, salidas: 2000, final: 4000, conceptos: [{ concepto: 'Ofrenda del culto', total: 5000, registros: 3 }], meses: [] }],
      custodias: [{ custodia: 'Caja', tipo: 'caja', final: 4000 }], obligaciones: [],
      inventario: { bienes: 1, valor: 450000, sin_valor: 0, altas: 2, bajas: [{ folio: 2, nombre: 'Sillas plásticas', fecha: '2026-12-10', motivo: 'Se rompieron con el uso', valor: null }] }, control: { meses_cerrados: 0, movimientos: 3, sin_comprobante: 1, por_aprobar: 0, anulados: 0, observaciones_abiertas: 0 } },
    estado_cuenta: { persona: 'Ana Prueba', compromisos: [{ fondo: 'Templo', cuota: 10000, periodicidad: 'mensual', inicio: '2026-01-01', esperado: 120000, pagado: 50000 }], recibos: [] }, mis_entregas: [],
    revisar_historia: { filas: 3, nuevas: 2, repetidas: 1, total_errores: 1, errores: [{ fila: 3, mensaje: 'Fila 3: monto vacío' }], fondos: [{ fondo: 'General', filas: 2, ingresos: 3000, egresos: 1000, neto: 2000, desde: '2026-09-01', hasta: '2026-09-30' }] } };
  return { tables, rpcs };
}
async function correr(roles, conMetas = false) {
  const fx = fixture(roles, conMetas), errores = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.onerror = e => errores.push(String(e));
  w.addEventListener('error', e => errores.push(e.message));
  const froms = [], llamadas = [];
  const q = (t) => { froms.push(t); const b = new Proxy({}, { get: (_, k) => k === 'then' ? (ok) => ok({ data: t === 'config' ? fx.tables.config[0] : (fx.tables[t] || []), error: null }) : () => b }); return b; };
  let cb;
  w.supabase = { createClient: () => ({
    auth: { onAuthStateChange: f => { cb = f; }, mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }) }, signOut: async () => { } },
    rpc: async (fn, args) => { llamadas.push({ fn, args }); return { data: fn in fx.rpcs ? fx.rpcs[fn] : null, error: null }; }, from: q, storage: { from: () => ({}) } }) };
  w.confirm = () => true; w.scrollTo = () => { };
  w.eval(src);
  cb('SIGNED_IN', { user: { id: uid, email: 'a@x.cl' } });
  await new Promise(r => setTimeout(r, 300));
  const t = w.__t, out = {};
  for (const [k] of (await import('node:util')).inspect ? [] : []) { }
  const vistas = [], grupos = [...w.document.querySelectorAll('#nav a')].map(a => a.getAttribute('href').slice(1));
  for (const g of grupos) { w.location.hash = g; t.draw(); for (const a of [g, ...[...w.document.querySelectorAll('#sub a')].map(a => a.getAttribute('href').slice(1))]) if (!vistas.includes(a)) vistas.push(a); }
  for (const v of vistas) { w.location.hash = v; t.draw(); out[v] = w.document.querySelector('#view').textContent.length; }
  return { t, w, errores, vistas, grupos, out, froms, llamadas, fx, sesion: (ev, s) => cb(ev, s) };
}
const check = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// contador solo
{
  const { t, w, errores, vistas } = await correr(['contador']);
  check(JSON.stringify(vistas) === '["inicio","ofrendas","guia","cuenta"]', 'D6 el contador ve solo lo suyo y la guía: ' + vistas.join(', '));
  w.location.hash = 'inicio'; t.draw(); const tx = w.document.querySelector('#view').textContent;
  check(tx.includes('Contar ofrenda') && tx.includes('Culto jueves') && tx.includes('Confirmar mi conteo') && !tx.includes('Dónde está el dinero'), 'D6 inicio del contador: contar y confirmar, sin saldos');
  check(tx.includes('Caja') && tx.includes('Confirmar como segunda persona'), 'S9 el contador ve el arqueo por firmar sin saldo');
  t.openM({ k: 'conteo', id: 'c-otro' }); const md = w.document.querySelector('#md').textContent;
  check(md.includes('•••') && md.includes('Tu conteo'), 'S8 el conteo de otra persona se ve ciego y pide el propio');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
// aviso de datos en el primer ingreso
{
  const { t, w, errores } = await correr(['tesorero']);
  const ver = () => ({ v: w.document.querySelector('#view').textContent, nav: w.document.querySelectorAll('#nav a').length });
  t.S.consents = []; w.location.hash = 'inicio'; t.draw(); let x = ver();
  check(/Tus datos en la tesorería/.test(x.v) && x.nav === 0 && w.document.querySelector('[data-a="datos-acepto"]') && w.document.querySelector('[data-a="datos-no"]'),
    'C1 quien aún no responde ve primero el aviso de datos, con «Acepto» y «No acepto», y nada más de la app');
  check(/dato sensible/.test(x.v) && /Mi cuenta/.test(x.v) && w.document.querySelector('details.aviso-det'), 'C2 el aviso dice por qué se pide, cómo retirarlo y trae el texto completo');
  { const ls = [...w.document.querySelectorAll('.aviso-leyes a')];
    check(ls.length === 2 && ls.every(a => a.href.startsWith('https://www.bcn.cl/') && a.target === '_blank' && a.rel === 'noopener noreferrer' && /otra pestaña/.test(a.textContent)) && /Ley 19\.628/.test(x.v),
      'C2b el aviso nombra la Ley 19.628 y enlaza al texto oficial en otra pestaña, sin entregar la dirección de la app'); }
  w.location.hash = 'movimientos'; t.draw(); check(/Tus datos en la tesorería/.test(ver().v), 'C3 no se llega a otra pantalla por la dirección sin responder');
  t.S.consents = [{ persona_id: 'p-yo', version: AVISO_DATOS.version, decision: 'rechaza', created_at: hoy + 'T10:00:00-03:00' }]; t.draw();
  check(/respondiste que no aceptas/.test(ver().v), 'C4 quien no aceptó lo ve al volver a entrar y puede aceptar');
  t.S.consents = [{ persona_id: 'p-yo', version: '2000-01', decision: 'acepta', created_at: '2000-01-01T10:00:00-03:00' }]; t.draw();
  check(/El aviso cambió/.test(ver().v), 'C5 si cambia la versión del aviso, se vuelve a pedir');
  t.S.consents = null; t.draw(); check(!/Tus datos en la tesorería/.test(ver().v), 'C6 con una base anterior (sin la tabla) no se bloquea a nadie');
  t.S.consents = [{ persona_id: 'p-yo', version: AVISO_DATOS.version, decision: 'acepta', created_at: hoy + 'T10:00:00-03:00' }];
  w.location.hash = 'cuenta'; t.draw(); x = ver();
  check(/Tus datos/.test(x.v) && /Aceptaste el aviso de datos/.test(x.v) && w.document.querySelector('[data-a="datos-retirar"]'), 'C7 en Mi cuenta se ve cuándo aceptó y se puede retirar con un botón');
  w.location.hash = 'personas'; t.draw(); t.openM({ k: 'persona', id: 'p-otro' });
  check(/Aviso de datos en la app/.test(w.document.querySelector('#md').textContent) && /Aún no responde/.test(w.document.querySelector('#md').textContent), 'C8 la ficha dice si la persona aceptó el aviso en la app');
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
  const { t, w, errores, vistas, grupos, froms, sesion } = await correr(['tesorero', 'aprobador', 'contador', 'receptor']);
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
  // listas largas: una página a la vez (25 filas en pantalla ancha), con los botones arriba y abajo y la cuenta de lo que se ve
  const filas = () => d.querySelectorAll('#view tbody tr').length, pags = () => [...d.querySelectorAll('#view .pag span')].map(x => x.textContent);
  t.draw(); check(filas() === 25 && pags().join('|') === '1 a 25 de 150|1 a 25 de 150', 'D4 el libro muestra una página de 25 movimientos y dice cuántos hay, arriba y abajo');
  check(d.querySelector('#view .pag button').getAttribute('aria-disabled') === 'true' && d.querySelectorAll('#view .pag button[aria-disabled]').length === 2, 'D4 en la primera página «Anterior» queda apagado y a la vista, sin moverse de su lugar');
  t.A.pag('libro:1:b'); check(filas() === 25 && pags()[0] === '26 a 50 de 150' && txt('#view tbody tr').includes('M-00175') && txt('#vivo').includes('Página 2 de 6'), 'D4 «Siguiente» trae los 25 que siguen y lo anuncia');
  t.A.pag('libro:-1:a'); t.A.pag('libro:-1:a'); check(pags()[0] === '1 a 25 de 150', 'D4 «Anterior» en la primera página no hace nada');
  for (let i = 0; i < 9; i++) t.A.pag('libro:1:a'); check(pags()[0] === '126 a 150 de 150' && d.querySelectorAll('#view .pag button')[1].getAttribute('aria-disabled') === 'true', 'D4 «Siguiente» se detiene en la última página');
  t.S.pg.libro.q = 'm-00051'; t.S.pg.libro.p = 0; t.draw(); check(filas() === 1 && !d.querySelector('#view .pag') && txt('#view').includes('1 movimiento ·'), 'D4 buscar por folio deja solo ese movimiento, sin botones de página');
  t.S.pg.libro.q = 'no existe'; t.draw(); check(filas() === 0 && txt('#view').includes('Ningún movimiento coincide') && !!d.querySelector('#view [data-a="lista-limpiar"]'), 'D4 si nada coincide, la lista lo dice y ofrece quitar la búsqueda');
  t.A['lista-limpiar']('libro'); check(filas() === 25 && d.querySelector('#lq-libro').value === '', 'D4 «Quitar búsqueda y filtros» vuelve a mostrar todo');
  const selMes = d.querySelector('#lf-libro-mes'); check(selMes?.tagName === 'SELECT' && selMes.options[0].text === 'Todos los meses' && selMes.options.length === 2, 'D4 el mes del libro se elige de una lista con los meses que tienen movimientos');
  selMes.value = hoy.slice(0, 7); selMes.dispatchEvent(new w.Event('change', { bubbles: true })); check(d.querySelector('#lf-libro-mes').value === hoy.slice(0, 7) && txt('#view').includes('Ver todos los meses'), 'D4 elegir un mes filtra el libro');
  t.S.movs = t.S.movs.slice(0, 26); t.draw(); check(filas() === 26 && !d.querySelector('#view .pag'), 'D4 con 26 movimientos van todos en una página: no queda una página con uno solo');
  // al salir, lo que se buscó o se trajo para esa persona no queda a la vista de quien entre después en el mismo equipo
  t.S.pg.libro.q = 'pago a juan'; t.S.log = [{ id: 1, ts: hoy, accion: 'INSERT', tabla: 'recibos', datos: {}, hash: 'x' }]; t.S.logListo = true; t.S.bal = { anio: 2026, data: {} }; t.S.pend = { '2026-11': [] };
  sesion('TOKEN_REFRESHED', { user: { id: uid, email: 'a@x.cl' } }); check(t.S.pg.libro?.q === 'pago a juan' && t.S.logListo, 'renovar la sesión de la misma persona no le borra la búsqueda ni la página en que iba');
  sesion('SIGNED_OUT', null);
  check(!t.S.pg.libro && !t.S.log.length && !t.S.logListo && t.S.bal == null && !Object.keys(t.S.pend).length, 'al salir no queda la búsqueda, la bitácora ni el balance de esa persona para quien entre después');
  sesion('SIGNED_IN', { user: { id: uid, email: 'a@x.cl' } }); await new Promise(r => setTimeout(r, 300));
  // recibo de una cuota: el mes también se elige de una lista, desde que partió el compromiso hasta un año adelante
  t.S.compromisos = [{ id: 'co-1', persona_id: 'p-otro', activo: true, cuota: 10000, periodicidad: 'mensual', inicio: '2026-10-01', fondo_id: 1 }];
  t.openM({ k: 'recibo-nuevo', persona: 'p-otro' }); const per = d.querySelector('#md form[data-f=recibo] [name=periodo]'), opm = [...per.options].map(o => o.value);
  check(per.tagName === 'SELECT' && per.value === hoy.slice(0, 7) && opm[0] === '2026-10' && opm.length === opm.indexOf(hoy.slice(0, 7)) + 13 && per.required, 'el mes de la cuota se elige de una lista que parte con el compromiso, llega a un año adelante y propone el mes en curso');
  t.closeM(); t.S.compromisos = [];
  // cierre: el mes se elige de una lista (en Firefox y Safari de escritorio «input type=month» es una casilla de texto)
  w.location.hash = 'cierre'; t.draw(); const cp = d.querySelector('#cp');
  check(cp.tagName === 'SELECT' && cp.value === t.S.cierreP && [...cp.options].some(o => o.value === hoy.slice(0, 7)), 'el mes del cierre se elige de una lista que llega hasta el mes en curso');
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
  check(vistas.join() === 'mios,guia,cuenta' && tx.includes('$50.000') && tx.includes('$10.000 mensual') && !/Diferencia|Esperado/.test(tx), 'D9 el aportante ve lo aportado y su compromiso, sin saldo en contra');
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
// mejoras de diciembre de 2026: título principal, filas con teclado, validación en español y balance anual
{
  const { t, w, errores, vistas } = await correr(['admin', 'tesorero', 'aprobador']);
  const d = w.document, sinH1 = [];
  for (const v of vistas) { w.location.hash = v; t.draw(); if (d.querySelectorAll('#view h1').length !== 1) sinH1.push(v); }
  check(!sinH1.length, 'D12 cada pantalla tiene un solo título principal ' + sinH1.join(', '));
  w.location.hash = 'libro'; t.draw(); t.A['libro-todo']();
  const fila = d.querySelector('#view tbody tr td button.fila');
  check(fila && fila.dataset.a === 'm' && fila.dataset.id.startsWith('mov:') && !fila.querySelector('div'), 'D12 la primera celda de cada fila es un botón que se alcanza con el teclado');
  check([...d.querySelectorAll('#view th')].every(th => th.textContent.trim()), 'D12 ningún encabezado de tabla queda sin nombre');
  t.openM({ k: 'mov-nuevo', id: '' });
  const f = d.querySelector('#md form[data-f=mov]'), monto = f.elements.monto, glosa = f.elements.glosa;
  check(f.noValidate && monto.dataset.v === 'monto' && glosa.maxLength === 300 && monto.getAttribute('aria-required') === 'true', 'los formularios validan en español: monto reconocido, largo máximo y campo obligatorio marcados');
  monto.value = '1250000'; monto.dispatchEvent(new w.Event('input', { bubbles: true }));
  check(monto.value === '1.250.000' && monto.nextElementSibling.textContent === 'un millón doscientos cincuenta mil pesos', 'el monto se separa en miles y se muestra en palabras: ' + monto.value + ' · ' + monto.nextElementSibling.textContent);
  check(t.S.modal.sucio === true, 'D14 el diálogo sabe que hay algo escrito sin guardar');
  t.closeM();
  w.location.hash = 'balance'; t.draw(); await new Promise(r => setTimeout(r, 60));
  const tb = d.querySelector('#view').textContent;
  check(tb.includes('Balance anual') && tb.includes('Saldo final') && tb.includes('Ofrenda del culto') && tb.includes('1 movimiento(s) sin comprobante'), 'el balance anual muestra saldos, conceptos y control del año');
  check(tb.includes('Bienes en uso al cierre') && tb.includes('Se rompieron con el uso') && tb.includes('B-00002'), 'I1 el balance anual trae el inventario y las bajas del año con su motivo');
  check(d.querySelector('#toast').getAttribute('role') === 'status', 'D13 el aviso parte como estado');
  t.toast('Algo falló', true); check(d.querySelector('#toast').getAttribute('role') === 'alert' && d.querySelector('#toast .tx'), 'D13 un error se anuncia como alerta y se cierra a mano');
  // S15: lo guardado sin señal por otra persona en este teléfono no se cuenta ni se envía con esta sesión
  w.localStorage.setItem('tes-cola', JSON.stringify([{ fn: 'crear_conteo', args: { p_cliente: 'a' }, etiqueta: 'De otra persona', uid: 'u-otro' }, { fn: 'crear_conteo', args: { p_cliente: 'b' }, etiqueta: 'Mío', uid: 'u-yo' }]));
  w.location.hash = 'inicio'; t.draw();
  check(/\b1 registro\(s\) guardado\(s\) en este teléfono/.test(d.querySelector('#net').textContent), 'S15 solo cuenta lo que guardó sin señal la persona que tiene la sesión');
  d.querySelector('#salir').click(); await new Promise(r => setTimeout(r, 30));
  check(JSON.parse(w.localStorage.getItem('tes-cola') || '[]').length === 1 && JSON.parse(w.localStorage.getItem('tes-cola'))[0].uid === 'u-otro', 'S15 al salir se borra lo propio y se conserva lo de la otra persona');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
// La app deja un reloj corriendo (cierre por inactividad): se termina el proceso de forma explícita.
// diciembre de 2026 (segunda parte): nombres por partes, teléfono con país, correo con ayuda, deudas y metas
{
  const { t, w, errores, vistas, llamadas } = await correr(['admin', 'tesorero', 'aprobador', 'receptor'], true);
  const d = w.document, ev = (el, tipo) => el.dispatchEvent(new w.Event(tipo, { bubbles: true })), espera = ms => new Promise(r => setTimeout(r, ms));
  check(vistas.includes('metas') && vistas.includes('obligaciones'), 'tesorería tiene las pantallas Deudas y Metas');
  // ficha nueva: nombres y apellidos por separado, país del teléfono, correo con lista para completar
  t.openM({ k: 'persona-nueva' }); let f = d.querySelector('#md form[data-f=persona]');
  check(f.elements.nombres && f.elements.apellido_paterno && f.elements.apellido_materno && !f.elements.nombre, 'la ficha de una persona pide nombres, apellido paterno y apellido materno');
  check(f.elements.nombres.required && f.elements.apellido_paterno.required && !f.elements.apellido_materno.required && f.elements.nombres.maxLength === 60 && f.elements.apellido_paterno.maxLength === 40, 'el apellido materno es opcional y cada parte tiene su largo máximo');
  check(f.elements.pais.value === 'CL' && f.elements.telefono.placeholder === '9 1234 5678' && d.getElementById('pe-tel-ay').textContent.includes('+56') && f.elements.telefono.getAttribute('aria-describedby').includes('pe-tel-ay'),
    'el teléfono parte en Chile, con su ejemplo y la ayuda unida al campo');
  check(f.elements.telefono.autocomplete === 'off' && f.elements.nombres.autocomplete === 'off' && f.elements.email.getAttribute('autocomplete') === 'off', 'el navegador no rellena la ficha de otra persona con los datos de quien usa la app');
  check(!!f.querySelector('.req-nota') && f.querySelector('details.grupo') && !f.querySelector('details.grupo').open, 'el formulario explica el asterisco y pliega los datos opcionales');
  f.elements.nombres.value = 'maría  josé'; ev(f.elements.nombres, 'focusout'); f.elements.apellido_paterno.value = "O'HIGGINS"; ev(f.elements.apellido_paterno, 'focusout');
  check(f.elements.nombres.value === 'María José' && f.elements.apellido_paterno.value === "O'Higgins", 'los nombres quedan con mayúscula inicial al salir del campo: ' + f.elements.nombres.value + ' ' + f.elements.apellido_paterno.value);
  f.elements.apellido_materno.value = 'Soto 2'; ev(f.elements.apellido_materno, 'focusout');
  check(d.getElementById(f.elements.apellido_materno.id + '-err')?.textContent.includes('solo con letras'), 'un apellido con números se avisa junto al campo, diciendo cómo escribirlo');
  f.elements.apellido_materno.value = 'Soto'; ev(f.elements.apellido_materno, 'input');
  const mail = f.elements.email; mail.value = 'maria@g'; ev(mail, 'input');
  check(mail.list && [...mail.list.options].map(o => o.value).includes('maria@gmail.com'), 'al escribir el correo se ofrece completarlo: ' + [...(mail.list?.options || [])].map(o => o.value).join(', '));
  mail.value = 'Maria@Gmial.com'; ev(mail, 'input'); ev(mail, 'focusout');
  const sug = d.querySelector('#md .sug-msg');
  check(mail.value === 'maria@gmial.com' && sug?.textContent.includes('maria@gmail.com'), 'un dominio mal escrito se detecta y se propone la corrección: ' + sug?.textContent);
  sug.querySelector('button').click(); check(mail.value === 'maria@gmial.com', 'la propuesta no se acepta con el mismo toque que la hizo aparecer');
  sug.dataset.t = Date.now() - 1000; sug.querySelector('button').click();
  check(mail.value === 'maria@gmail.com' && !d.querySelector('#md .sug-msg'), 'al aceptar la propuesta, el correo queda corregido');
  const tel = f.elements.telefono; tel.value = '912345'; ev(tel, 'focusout');
  check(d.getElementById('pe-tel-err')?.textContent.includes('9 dígitos'), 'un teléfono incompleto dice cuántos dígitos faltan: ' + d.getElementById('pe-tel-err')?.textContent);
  check(d.getElementById('pe-tel-err')?.parentElement === d.getElementById('pe-tel').closest('.tel').parentElement, 'el aviso del teléfono queda debajo del campo, no dentro de él');
  tel.value = '+54 9 11 2345 6789'; ev(tel, 'input'); ev(tel, 'focusout');
  check(f.elements.pais.value === 'AR' && tel.value === '9 11 2345 6789' && !d.getElementById('pe-tel-err'), 'al pegar un número de otro país, el país se corrige solo: ' + f.elements.pais.value + ' ' + tel.value);
  f.elements.pais.value = 'CL'; ev(f.elements.pais, 'change'); tel.value = '9 8765 4321'; ev(tel, 'focusout');
  f.elements.consent.checked = true; llamadas.length = 0;
  f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  const gp = llamadas.find(x => x.fn === 'guardar_persona')?.args;
  check(gp && gp.p_nombres === 'María José' && gp.p_apellido_paterno === "O'Higgins" && gp.p_apellido_materno === 'Soto' && gp.p_nombre === "María José O'Higgins Soto" && gp.p_telefono === '+56987654321' && gp.p_email === 'maria@gmail.com',
    'la ficha se guarda con las partes del nombre, el nombre completo y el teléfono con su código: ' + JSON.stringify(gp && [gp.p_nombre, gp.p_telefono]));
  // ficha anterior (nombre en una sola casilla): se propone la separación y se avisa
  t.openM({ k: 'persona', id: 'p-otro', editar: true }); f = d.querySelector('#md form[data-f=persona]');
  check(f.elements.nombres.value === 'Beto' && f.elements.apellido_paterno.value === 'Otro' && d.querySelector('#md .note')?.textContent.includes('una sola casilla'), 'una ficha anterior se abre con el nombre ya separado y pide revisarlo');
  // empresa: un solo nombre, sin consentimiento
  f.querySelector('input[name=tipo][value=entidad]').checked = true; ev(f.querySelector('input[name=tipo][value=entidad]'), 'change'); f = d.querySelector('#md form[data-f=persona]');
  check(f.elements.nombre && !f.elements.nombres && !f.elements.consent, 'una empresa o entidad lleva un solo nombre y no pide consentimiento');
  t.closeM();
  // lista de personas: buscar sin tildes y ordenar por apellido
  t.S.personas.push({ id: 'p-n', nombre: 'Ángela Ñanco Soto', nombres: 'Ángela', apellido_paterno: 'Ñanco', apellido_materno: 'Soto', roles: [], activo: true, tipo: 'persona', consentimiento: true, telefono: '+56911112222' });
  w.location.hash = 'personas'; t.draw(); t.S.pg.personas.q = 'angela nanco'; t.draw();
  check(d.querySelectorAll('#view tbody tr').length === 1 && d.querySelector('#view tbody').textContent.includes('+56 9 1111 2222'), 'la búsqueda de personas no depende de las tildes y el teléfono se muestra en bloques');
  t.S.pg.personas.q = '9 1111 2222'; t.draw(); check(d.querySelectorAll('#view tbody tr').length === 1, 'una persona también se encuentra por su teléfono, escrito con o sin espacios');
  t.S.pg.personas.q = ''; t.S.f.pord = 'apellido'; t.draw();
  check(d.querySelector('#view tbody').textContent.includes('Ñanco Soto, Ángela') && !!d.querySelector('#view search input[type=search]'), 'la lista se puede ordenar por apellido');
  // deudas: lo que falta primero, y abono directo cuando no hay calendario
  w.location.hash = 'obligaciones'; t.draw(); const deudas = d.querySelector('#view');
  check(deudas.querySelector('h1').textContent === 'Deudas' && deudas.querySelectorAll('article.deuda progress').length === 2 && deudas.textContent.includes('por pagar de $1.000.000'), 'cada deuda muestra primero cuánto falta, con su barra');
  check(!!deudas.querySelector('[data-id="mov-nuevo:obligacion:ob-2"]') && !!deudas.querySelector('[data-id="meta:nueva:ob-2"]') && !deudas.querySelector('[data-id="meta:nueva:ob-1"]'), 'una deuda sin calendario ofrece registrar un abono, y sin meta ofrece crearla');
  t.openM({ k: 'mov-nuevo', id: 'obligacion:ob-2' }); f = d.querySelector('#md form[data-f=mov]');
  check(d.querySelector('#md h2').textContent === 'Abono a una deuda' && f.elements.tipo.value === 'egreso' && f.elements.glosa.value === 'Abono Préstamo interno' && f.querySelectorAll('fieldset.grupo').length === 3, 'el abono a una deuda llega con el tipo y la glosa puestos, y el formulario va en tres grupos');
  f.elements.monto.value = '50000'; f.elements.custodia.value = '1'; f.elements.categoria.innerHTML = '<option value="7" selected>Abono</option>'; llamadas.length = 0;
  f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  const rm = llamadas.find(x => x.fn === 'registrar_movimiento')?.args;
  check(rm && rm.p_obligacion === 'ob-2' && rm.p_cuota === null && rm.p_monto === 50000 && rm.p_tipo === 'egreso', 'el abono se registra contra la deuda: ' + JSON.stringify(rm && [rm.p_obligacion, rm.p_monto]));
  // Estatuto, art. 22: un préstamo o una hipoteca necesitan su acuerdo de asamblea
  t.closeM(); w.location.hash = 'obligaciones'; t.draw();
  check(d.querySelectorAll('#view [data-id^="oblig-acuerdo:"]').length === 2 && d.querySelector('#view').textContent.includes('Falta el acuerdo de la asamblea'),
    'E1 un préstamo o una hipoteca sin acuerdo de asamblea lo dicen en su tarjeta y ofrecen enlazarlo');
  const ponAcuerdos = () => { t.S.acuerdos = [{ id: 'ac-1', fecha: '2026-09-27', organo: 'asamblea', numero: 'Asamblea 2/2026', materia: 'Autoriza la hipoteca' },
                  { id: 'ac-2', fecha: '2026-11-02', organo: 'directorio', numero: null, materia: 'Reembolsos a directores' }]; };
  ponAcuerdos();
  t.openM({ k: 'oblig-acuerdo', id: 'ob-1' }); let sa = d.querySelector('#md form[data-f="oblig-acuerdo"] select[name=acuerdo]');
  check(sa && [...sa.options].some(o => o.value === 'ac-1') && ![...sa.options].some(o => o.value === 'ac-2'), 'E2 para enlazar se ofrecen solo acuerdos de la asamblea');
  sa.value = 'ac-1'; llamadas.length = 0; d.querySelector('#md form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  check(llamadas.some(x => x.fn === 'enlazar_acuerdo_obligacion' && x.args.p_obligacion === 'ob-1' && x.args.p_acuerdo === 'ac-1'), 'E2 enlazar llama a la base con la deuda y el acuerdo');
  t.closeM(); ponAcuerdos(); t.S.obligs.find(o => o.id === 'ob-1').acuerdo_id = 'ac-1'; t.draw();   // tras guardar, la app recarga desde la base simulada
  check(!d.querySelector('#view [data-id="oblig-acuerdo:ob-1"]') && !!d.querySelector('#view [data-id="oblig-acuerdo:ob-2"]') && d.querySelector('#view').textContent.includes('Asamblea 27-09-2026'),
    'E3 con su acuerdo, la deuda deja de pedirlo y muestra cuál es');
  t.openM({ k: 'oblig-nueva' }); sa = d.querySelector('#md form[data-f=oblig] select[name=acuerdo]');
  check(sa && [...sa.options].map(o => o.value).join() === ',ac-1', 'E3 al agregar una deuda se elige el acuerdo de la asamblea, o se deja para después');
  t.closeM();
  // Estatuto, art. 26 b): lo que sale de la cuenta de la iglesia lo aprueba el presidente
  t.S.custodias.push({ id: 2, nombre: 'Cuenta de la iglesia', tipo: 'cuenta_iglesia', activo: true });
  t.S.movs.push({ id: 'm-cc', folio: 9, fecha: hoy, tipo: 'egreso', monto: 10000, fondo_id: 1, fondo: 'General', custodia_id: 2, custodia: 'Cuenta de la iglesia', estado: 'por_aprobar',
    origen: 'manual', created_by: 'p-otro', con_respaldo: true, glosa: 'Pago desde la cuenta', medio: 'transferencia', registrado_at: hoy + 'T12:00:00-03:00', registrado_por: 'Beto Otro' });
  t.S.cfg.presidente_id = null; t.openM({ k: 'mov', id: 'm-cc' });
  check(!d.querySelector('#md [data-a="aprobar"]') && d.querySelector('#md').textContent.includes('aún falta indicar quién es'), 'E4 sin presidente indicado, el giro dice que espera y nadie ve «Aprobar»');
  t.S.cfg.presidente_id = 'p-otro'; t.renderModal(true);
  check(!d.querySelector('#md [data-a="aprobar"]') && d.querySelector('#md').textContent.includes('el presidente, Beto Otro'), 'E4 otro aprobador no ve «Aprobar» y sabe quién lo aprueba');
  t.S.cfg.presidente_id = 'p-yo'; t.renderModal(true);
  check(!!d.querySelector('#md [data-a="aprobar"]'), 'E5 el presidente ve «Aprobar»');
  t.S.cfg.presidente_id = 'p-otro'; t.S.movs.find(m => m.id === 'm-cc').persona_id = 'p-otro'; t.renderModal(true);
  check(!!d.querySelector('#md [data-a="aprobar"]') && !d.querySelector('#md').textContent.includes('lo aprueba el presidente'), 'E6 un pago al presidente lo aprueba otro aprobador');
  t.closeM(); t.S.cfg.presidente_id = null;
  // Configuración: indicar quién es el presidente
  w.location.hash = 'config'; t.draw();
  check(d.querySelector('#view').textContent.includes('Aún no se indica quién es el presidente') && !d.querySelector('#view form[data-f=presidente]'),
    'E7 sin nadie que pueda serlo, Configuración explica qué falta en vez de mostrar el formulario');
  Object.assign(t.S.personas.find(p => p.id === 'p-yo'), { directorio: true }); t.draw();
  const fp = d.querySelector('#view form[data-f=presidente]');
  check(fp && [...fp.elements.persona.options].map(o => o.value).join() === ',p-yo' && [...fp.elements.acuerdo.options].map(o => o.value).join() === ',ac-1',
    'E7 se elige entre quienes integran el directorio y aprueban, con un acuerdo de la asamblea');
  fp.elements.persona.value = 'p-yo'; fp.elements.acuerdo.value = 'ac-1'; llamadas.length = 0; fp.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  check(llamadas.some(x => x.fn === 'designar_presidente' && x.args.p_persona === 'p-yo' && x.args.p_acuerdo === 'ac-1'), 'E7 guardar llama a la base con la persona y el acuerdo');
  Object.assign(t.S.personas.find(p => p.id === 'p-yo'), { directorio: false }); t.S.acuerdos = []; t.S.custodias.pop(); t.S.movs.pop(); t.draw();
  // Estatuto, art. 26 e): inventario de bienes
  w.location.hash = 'inventario'; t.draw(); let iv = d.querySelector('#view');
  check(vistas.includes('inventario') && iv.textContent.includes('Mesa de sonido') && !iv.textContent.includes('Sillas plásticas') && iv.textContent.includes('Dados de baja'),
    'I2 Inventario muestra los bienes en uso; los dados de baja se cuentan aparte');
  const fu = iv.querySelector('select[data-lf="bienes:uso"]'); fu.value = 'baja'; fu.dispatchEvent(new w.Event('change', { bubbles: true })); iv = d.querySelector('#view');
  check(iv.textContent.includes('Sillas plásticas') && iv.textContent.includes('De baja') && !iv.textContent.includes('Mesa de sonido'), 'I2 el filtro muestra los bienes dados de baja');
  fu.value = 'uso'; fu.dispatchEvent(new w.Event('change', { bubbles: true }));
  t.openM({ k: 'bien', id: 'bi-1' });
  check(d.querySelector('#md').textContent.includes('B-00001') && d.querySelector('#md [data-id="bien-editar:bi-1"]') && d.querySelector('#md [data-id="bien-baja:bi-1"]'), 'I3 el tesorero abre un bien y puede editarlo o darlo de baja');
  t.openM({ k: 'bien', id: 'bi-2' });
  check(d.querySelector('#md').textContent.includes('Se rompieron con el uso') && !d.querySelector('#md [data-id^="bien-editar"]'), 'I3 un bien dado de baja muestra el motivo y ya no se edita');
  t.openM({ k: 'bien-nuevo' }); let fb = d.querySelector('#md form[data-f=bien]');
  fb.elements.nombre.value = 'Proyector Epson'; fb.elements.categoria.value = 'computacion'; fb.elements.cantidad.value = '2'; fb.elements.ubicacion.value = 'Templo'; fb.elements.valor.value = '380.000';
  llamadas.length = 0; fb.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  const gb = llamadas.find(x => x.fn === 'guardar_bien');
  check(gb && gb.args.p_id === null && gb.args.p_nombre === 'Proyector Epson' && gb.args.p_cantidad === 2 && gb.args.p_valor === 380000 && gb.args.p_movimiento === null && gb.args.p_origen === 'compra',
    'I4 agregar un bien llama a la base con lo escrito, el valor como número y sin pago enlazado');
  t.closeM(); t.openM({ k: 'bien-nuevo' }); fb = d.querySelector('#md form[data-f=bien]');
  fb.elements.nombre.value = 'Atril'; llamadas.length = 0; fb.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  check(llamadas.find(x => x.fn === 'guardar_bien')?.args.p_valor === null, 'I4 un valor vacío se guarda como «sin anotar», no como cero');
  t.closeM(); t.openM({ k: 'bien-baja', id: 'bi-1' }); const fbj = d.querySelector('#md form[data-f="bien-baja"]');
  fbj.elements.motivo.value = 'Se vendió a otra iglesia'; llamadas.length = 0; fbj.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  check(llamadas.some(x => x.fn === 'dar_baja_bien' && x.args.p_id === 'bi-1' && x.args.p_motivo === 'Se vendió a otra iglesia' && x.args.p_fecha === hoy), 'I5 dar de baja llama a la base con la fecha y el motivo');
  t.closeM(); w.location.hash = 'inicio'; t.draw();
  // metas: tarjeta, porcentaje o monto, y lo que espera aprobación aparte
  w.location.hash = 'metas'; t.draw(); let m = d.querySelector('#view');
  const pr = m.querySelector('article.meta progress');
  check(m.querySelector('h1').textContent === 'Metas' && pr && pr.max === 100 && pr.value === 12.5 && pr.getAttribute('aria-label') === 'Avance de Pagar la hipoteca', 'la meta muestra su avance con una barra de progreso con nombre');
  check(m.querySelector('.meta-n b').textContent.replace(/\s/g, ' ') === '12,5 %' && m.textContent.includes('Falta pagar $875.000') && m.textContent.includes('1 de 8 cuotas pagadas'), 'en porcentaje: ' + m.querySelector('.meta-n').textContent);
  check(!!m.querySelector('.meta-bar .tram') && m.textContent.includes('Por aprobar: $25.000'), 'lo que espera aprobación se muestra aparte y no suma al avance');
  const rb = d.getElementById('mv-monto'); rb.checked = true; ev(rb, 'change'); m = d.querySelector('#view');
  check(m.querySelector('.meta-n b').textContent === '$125.000' && w.localStorage.getItem('tes-metas-ver') === 'monto' && d.getElementById('mv-monto').checked, 'quien mira elige ver el avance en monto, y la elección se recuerda');
  d.getElementById('mv-pct').checked = true; ev(d.getElementById('mv-pct'), 'change');
  t.openM({ k: 'meta', id: 'me-1' }); f = d.querySelector('#md form[data-f=meta]');
  check(f.elements.nombre.value === 'Pagar la hipoteca' && f.elements.visible.value === 'miembros' && f.elements.mostrar.value === 'porcentaje' && !f.elements.mtipo && f.elements.activa.checked, 'al editar una meta no se puede cambiar qué mide');
  f.elements.nombre.value = 'Pagar la hipoteca del templo'; llamadas.length = 0; f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await espera(80);
  const gm = llamadas.find(x => x.fn === 'guardar_meta')?.args;
  check(gm && gm.p_id === 'me-1' && gm.p_nombre === 'Pagar la hipoteca del templo' && gm.p_tipo === null && gm.p_visible === 'miembros' && gm.p_mostrar === 'porcentaje' && gm.p_activa === true, 'guardar la meta envía sus datos sin tocar el tipo');
  t.openM({ k: 'meta', id: 'nueva:ob-2' }); f = d.querySelector('#md form[data-f=meta]');
  check(f.elements.mtipo.value === 'deuda' && f.elements.obligacion.value === 'ob-2' && f.elements.nombre.value === 'Préstamo interno' && f.elements.visible.value === 'tesoreria', 'una meta nueva para una deuda parte con su nombre y visible solo para tesorería');
  t.closeM();
  // inicio: tarjeta de metas y aviso de cierre atrasado
  t.S.cfg.dias_gracia_cierre = 0; w.location.hash = 'inicio'; t.draw(); const ini = d.querySelector('#view').textContent;
  check(ini.includes('Metas') && ini.includes('Pagar la hipoteca') && /Hay (un cierre atrasado|cierres atrasados)/.test(ini), 'Inicio muestra las metas y avisa cuando un cierre está atrasado');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
// lo que ve un miembro: solo lo publicado, sin montos si la meta es «solo porcentaje»
{
  const { t, w, errores, vistas } = await correr([], true);
  const d = w.document; w.location.hash = 'metas'; t.draw(); const m = d.querySelector('#view');
  check(vistas.join() === 'mios,metas,guia,cuenta', 'un miembro ve la pestaña Metas cuando hay metas publicadas: ' + vistas.join());
  check(m.querySelector('.meta-n b').textContent.replace(/\s/g, ' ') === '12,5 %' && !/\$\s?\d/.test(m.querySelector('article.meta').textContent) && !m.querySelector('[data-id^="meta"]') && !m.querySelector('article.meta details'), 'un miembro ve el porcentaje, sin montos, sin detalle interno y sin botones de edición');
  check(!m.querySelector('.segc'), 'si ninguna meta publica montos, no se ofrece cambiar a monto');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
// ----- guía: bienvenida por rol, lo que te toca, paso a paso, palabras y ayuda de cada pantalla -----
{
  const { t, w, errores, vistas } = await correr(['tesorero']);
  const d = w.document, v = () => d.querySelector('#view'), txt = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  w.location.hash = 'inicio'; t.draw();
  const bv = v().querySelector('.bienvenida');
  check(bv && txt(bv).includes('Tu rol: Tesorero') && txt(bv).includes('Llevas el registro del dinero') && txt(bv).length < 260 && bv.querySelector('[data-a="recorrido"]') && bv.querySelector('[data-a="ir"][data-id="guia"]') && bv.querySelector('[data-a="guia-ok"]'),
    'G1 la primera vez, Inicio dice tu rol en dos líneas y ofrece mostrarte la pantalla, ver la guía o dejarlo para después');
  bv.querySelector('[data-a="recorrido"]').click();
  check(t.S.modal?.k === 'ayuda' && !d.querySelector('.rec'), 'G1b si la pantalla no se puede medir, «Mostrarme la pantalla» abre la ayuda escrita en vez de quedar sin hacer nada');
  t.closeM();
  const toca = v().querySelector('.toca');
  check(toca && txt(toca).includes('Lo que te toca ahora') && txt(toca).includes('Prepara el cierre de') && toca.querySelector('[data-a="ir"][data-id="cierre"]') && toca.querySelector('[data-a="guia"][data-id="cerrar-mes"]'),
    'G2 «Lo que te toca ahora» sale de los datos: cada línea lleva a su pantalla y ofrece el paso a paso');
  toca.querySelector('[data-a="guia"][data-id="cerrar-mes"]').click();
  check(t.S.modal?.k === 'ayuda' && txt(d.querySelector('#md h2')) === 'Cerrar el mes' && d.querySelectorAll('#md ol.pasos-n li').length === 4 && txt(d.querySelector('#md')).includes('Por qué importa'),
    'G3 «¿Cómo se hace?» abre los pasos de esa tarea, con el porqué');
  d.querySelector('#md [data-a="hacer"][data-id="cerrar-mes"]').click(); await new Promise(r => setTimeout(r, 30)); t.draw();
  const ac = v().querySelector('.acomp');
  check(!t.S.modal && w.location.hash === '#cierre' && ac && txt(ac).includes('Estás haciendo: Cerrar el mes') && ac.querySelectorAll('ol.pasos-n li').length === 4, 'G4 el botón de la tarea lleva a su pantalla con los pasos a la vista');
  ac.querySelector('[data-a="acomp-fin"]').click();
  check(!v().querySelector('.acomp'), 'G4b los pasos se ocultan con su botón');
  w.location.hash = 'inicio'; t.draw();
  v().querySelector('[data-a="guia-ok"]').click();
  check(!v().querySelector('.bienvenida') && w.localStorage.getItem('tes-guia') === 'p-yo:tesorero', 'G5 «Entendido» guarda que ya se vio y la bienvenida no vuelve');
  t.draw(); check(!v().querySelector('.bienvenida'), 'G5 la bienvenida sigue oculta al volver a dibujar');
  t.S.personas.find(x => x.id === 'p-yo').roles = ['tesorero', 'aprobador']; t.draw();
  check(txt(v().querySelector('.bienvenida')).includes('Tus roles: Tesorero, Aprobador (directorio)'), 'G6 con un rol nuevo, la bienvenida vuelve y lo nombra');
  t.S.personas.find(x => x.id === 'p-yo').roles = ['tesorero'];
  // la pantalla Guía
  w.location.hash = 'guia'; t.draw();
  const chips = [...v().querySelectorAll('.chipr')];
  check(txt(v().querySelector('h1')) === 'Guía' && chips.length === 8 && chips.filter(c => c.getAttribute('aria-pressed') === 'true').map(txt).join() === 'Tesorero', 'G7 la guía parte por el rol propio y ofrece los ocho roles');
  const procs = [...v().querySelectorAll('details.proc')];
  check(procs.length === 15 && procs[0].open && procs.filter(p => p.open).length === 1 && txt(procs[0].querySelector('summary')) === 'Recibir una ofrenda ya contada' && procs[0].querySelector('[data-a="hacer"][data-id="recibir-conteo"]'),
    'G8 las tareas del rol van en orden, con la primera abierta y su botón para hacerla');
  check(v().querySelectorAll('dl.glos dt').length >= 25 && txt(v().querySelector('dl.glos dt')) === 'Acuerdo', 'G9 el glosario va completo y en orden alfabético');
  v().querySelector('.chipr[data-id="contador"]').click();
  check(txt(v().querySelector('#rol-t')).includes('(no es tu rol)') && txt(v().querySelector('details.proc summary')).includes('Lo hace: Contador de ofrenda') && !v().querySelector('details.proc [data-a="hacer"]') && d.activeElement?.dataset.id === 'contador',
    'G10 se puede mirar otro rol: dice quién lo hace, no ofrece hacerlo y el foco sigue en el rol elegido');
  // ayuda de cada pantalla
  check(!d.querySelector('#ayuda').hidden, 'G11 el botón Ayuda está en el encabezado con la sesión abierta');
  let sinAyuda = [];
  for (const k of vistas) { w.location.hash = k; t.draw(); d.querySelector('#ayuda').click(); const h = d.querySelector('#md h2'); if (t.S.modal?.k !== 'ayuda' || !txt(h).startsWith('Ayuda · ') || !d.querySelector('#md details.proc, #md dl.glos') || txt(d.querySelector('#md .lead')).length < 20 || !d.querySelector('#md [data-a="recorrido"]')) sinAyuda.push(k); t.closeM(); }
  check(!sinAyuda.length, 'G12 cada pantalla del tesorero tiene su ayuda: para qué sirve, mostrarla y sus pasos o palabras' + (sinAyuda.length ? ': faltan ' + sinAyuda.join(', ') : ''));
  w.location.hash = 'ofrendas'; t.draw(); d.querySelector('#ayuda').click();
  const pa = [...d.querySelectorAll('#md details.proc summary')].map(txt);
  check(pa[0] === 'Recibir una ofrenda ya contada' && pa.length === 3 && pa[1].includes('Lo hace: Contador de ofrenda') && txt(d.querySelector('#md')).includes('Palabras que verás aquí'),
    'G13 la ayuda de Ofrendas pone primero lo que hace el tesorero y después lo que hacen otros, con las palabras de la pantalla');
  t.closeM();
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
{
  const { t, w, errores } = await correr(['contador']);
  const d = w.document, v = () => d.querySelector('#view'), txt = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  w.location.hash = 'inicio'; t.draw();
  check(txt(v().querySelector('.bienvenida')).includes('Tu rol: Contador de ofrenda') && v().querySelector('.bienvenida [data-a="recorrido"]') && v().querySelector('[data-t="esperan"]'), 'G14 el contador ve su bienvenida en su Inicio');
  w.location.hash = 'guia'; t.draw();
  v().querySelector('details.proc [data-a="hacer"][data-id="contar-ofrenda"]').click();
  check(t.S.modal?.k === 'conteo-nuevo' && d.querySelectorAll('#md details.pasos-f[open] ol.pasos-n li').length === 5 && d.querySelector('#md form'), 'G15 desde la guía, «Contar ofrenda» abre el formulario con los pasos arriba');
  t.closeM();
  d.querySelector('#view [data-a="m"][data-id="conteo-nuevo"], #nav a')?.dispatchEvent(new w.Event('x')); w.location.hash = 'inicio'; t.draw();
  d.querySelector('#view .acts [data-a="m"][data-id="conteo-nuevo"]').click();
  check(t.S.modal?.k === 'conteo-nuevo' && !d.querySelector('#md details.pasos-f'), 'G15b quien abre el formulario con el botón de siempre no ve los pasos: la guía no estorba a quien ya sabe');
  t.closeM(); w.location.hash = 'guia'; t.draw();
  check(v().querySelector('#proc-corregir') && !v().querySelector('#proc-corregir [data-a]'), 'G16 una tarea que no tiene pantalla propia no ofrece botón');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
{
  const { t, w, errores } = await correr([]);
  const d = w.document, v = () => d.querySelector('#view'), txt = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  w.location.hash = 'mios'; t.draw();
  check(txt(v().querySelector('.bienvenida')).includes('Tu rol: Aportante') && txt(v().querySelector('.bienvenida')).includes('Ves tus propios aportes y recibos.') && v().querySelector('[data-t="aportes"]'), 'G17 quien solo aporta también recibe su bienvenida');
  w.location.hash = 'guia'; t.draw();
  check(txt(v().querySelector('.chipr[aria-pressed="true"]')) === 'Aportante' && v().querySelectorAll('details.proc').length === 1, 'G18 la guía del aportante muestra solo lo suyo');
  check(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
}
// Cambio de dirección: con DIRECCION_PRINCIPAL, quien abre la app en la dirección antigua pasa a la principal, pero solo después de enviar lo guardado sin señal.
async function abrirEn(url, cola = [], roles = ['tesorero']) {
  const src2 = src.replace("const CFG = { SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'y' };", "const CFG = { SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'y', DIRECCION_PRINCIPAL: 'https://tesoreria.iglesia.cl' };").replace(/location\.replace\(/g, 'window.__fueA(');
  const fx = fixture(roles), errores = [], fueA = [], enviados = [];
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
  w.onerror = e => errores.push(String(e)); w.__fueA = u => fueA.push(u); w.confirm = () => true; w.scrollTo = () => { };
  if (cola.length) w.localStorage.setItem('tes-cola', JSON.stringify(cola));
  const q = (t) => { const b = new Proxy({}, { get: (_, k) => k === 'then' ? (ok) => ok({ data: t === 'config' ? fx.tables.config[0] : (fx.tables[t] || []), error: null }) : () => b }); return b; };
  let cb;
  w.supabase = { createClient: () => ({ auth: { onAuthStateChange: f => { cb = f; }, mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }) }, signOut: async () => { } },
    rpc: async (fn, args) => { if (args?.p_cliente) enviados.push(args.p_cliente); return { data: fn in fx.rpcs ? fx.rpcs[fn] : null, error: null }; }, from: q, storage: { from: () => ({}) } }) };
  w.eval(src2 + '\nwindow.__t = { S, draw, verUrl: typeof verUrl === "function" ? verUrl : null };');
  await new Promise(r => setTimeout(r, 50));
  return { w, t: w.__t, fueA, enviados, errores, entrar: async () => { cb('SIGNED_IN', { user: { id: uid, email: 'a@x.cl' } }); await new Promise(r => setTimeout(r, 300)); } };
}
{
  const a = await abrirEn('https://tesoreria-iar.pages.dev/#v=AB12');
  check(a.fueA.length === 1 && a.fueA[0] === 'https://tesoreria.iglesia.cl/#v=AB12', 'T1 un recibo con la dirección antigua abre en la principal, con el mismo código: ' + a.fueA.join(' '));
  const b = await abrirEn('https://tesoreria.iglesia.cl/');
  check(!b.fueA.length, 'T2 en la dirección principal la app no se mueve');
  const item = { fn: 'registrar_conteo', args: { p_cliente: 'cli-1' }, etiqueta: 'Ofrenda', at: new Date().toISOString(), uid };
  const c = await abrirEn('https://tesoreria-iar.pages.dev/', [item]);
  const barra = () => c.w.document.querySelector('#net').textContent.replace(/\s+/g, ' ');
  check(!c.fueA.length && /se cambió a tesoreria\.iglesia\.cl/.test(barra()) && /quedan 1 registro/.test(barra()) && /entra con tu cuenta/.test(barra()), 'T3 con algo guardado sin señal y sin sesión, la app avisa y no se va: ' + barra().slice(0, 160));
  await c.entrar();
  check(c.enviados.includes('cli-1') && c.fueA.length === 1 && c.fueA[0] === 'https://tesoreria.iglesia.cl/', 'T4 al entrar, envía lo pendiente y recién ahí pasa a la principal: ' + c.fueA.join(' '));
  { const d = await abrirEn('https://tesoreria.iglesia.cl/', [], ['admin']); await d.entrar(); d.w.location.hash = 'config'; d.t.draw();
    const v = d.w.document.querySelector('#view');
    check(v.querySelector('input[readonly]')?.value === 'https://tesoreria.iglesia.cl/' && v.querySelector('input[type=hidden][name=url]') && !v.querySelector('[data-a="usar-url"]'), 'T5 con dirección principal, Configuración la muestra fija y no ofrece cambiarla'); }
  check(![a, b, c].some(x => x.errores.length), 'sin errores de JavaScript en el cambio de dirección ' + [a, b, c].flatMap(x => x.errores).join(' | '));
}
process.exit(process.exitCode ?? 0);

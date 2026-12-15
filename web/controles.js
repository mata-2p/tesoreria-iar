// Controles propios para fechas y listas de opciones, iguales en todo navegador y siempre en español.
// El campo original (<input type="date"> o <select>) se queda en el formulario: guarda el valor, lo valida
// y avisa sus cambios como siempre. Este módulo solo pone encima un control que se ve y se maneja mejor:
// - Fecha: se escribe día-mes-año (15-12-2026, 15/12/2026 o 15122026) o se elige en un calendario que empieza
//   el lunes, marca hoy, salta rápido a otro mes o año y tiene «Hoy» y «Limpiar».
// - Lista de opciones: alto limitado con desplazamiento y, si son muchas, un buscador que no distingue tildes.
// - Archivo: un botón «Elegir foto o PDF» y el nombre de lo elegido, en vez del «Choose Files» del navegador.
// Ambos se manejan enteros con el teclado y se anuncian bien en un lector de pantalla.
// Sin importaciones: los íconos y el día de hoy (de Chile) los entrega app.js al iniciar.

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_C = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'];
export const BUSCAR_DESDE = 9;   // con 9 opciones o más, la lista trae buscador

/* ---------- partes puras (se prueban sin navegador) ---------- */
const pad = n => String(n).padStart(2, '0');
const isoDe = (a, m, d) => `${a}-${pad(m + 1)}-${pad(d)}`;          // m: 0 = enero
const partes = iso => [+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)];
const diasDelMes = (a, m) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
export const plano = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const esIso = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''));

// Lo que la persona escribió, como fecha AAAA-MM-DD. '' si está vacío; null si no es una fecha que exista.
export function leerFecha(txt) {
  const s = String(txt ?? '').trim();
  if (!s) return '';
  let m, a, mes, d;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [a, mes, d] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/^(\d{1,2})\s*[/.\-\s]\s*(\d{1,2})\s*[/.\-\s]\s*(\d{4}|\d{2})$/))) [d, mes, a] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/))) [d, mes, a] = [+m[1], +m[2], +m[3]];
  else return null;
  if (a < 100) a += 2000;
  if (mes < 1 || mes > 12 || d < 1 || d > diasDelMes(a, mes - 1)) return null;
  return isoDe(a, mes - 1, d);
}
export const mostrarFecha = iso => esIso(iso) ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '';
export const sumarDias = (iso, n) => { const [a, m, d] = partes(iso); const t = new Date(Date.UTC(a, m, d + n)); return isoDe(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
// Mismo día n meses después; si ese mes es más corto, el último día (31 de enero + 1 mes = 28 o 29 de febrero).
export const sumarMeses = (iso, n) => { const [a, m, d] = partes(iso), t = new Date(Date.UTC(a, m + n, 1)); const a2 = t.getUTCFullYear(), m2 = t.getUTCMonth(); return isoDe(a2, m2, Math.min(d, diasDelMes(a2, m2))); };
export const diaSemana = iso => { const [a, m, d] = partes(iso); return (new Date(Date.UTC(a, m, d)).getUTCDay() + 6) % 7; };   // 0 = lunes
export const fechaLarga = iso => { const [a, m, d] = partes(iso); return `${DIAS[diaSemana(iso)]} ${d} de ${MESES[m]} de ${a}`; };
// Las seis semanas que muestra el calendario de un mes, de lunes a domingo.
export function semanas(a, m) {
  let dia = sumarDias(isoDe(a, m, 1), -diaSemana(isoDe(a, m, 1)));
  return Array.from({ length: 6 }, () => Array.from({ length: 7 }, () => { const x = dia; dia = sumarDias(dia, 1); return x; }));
}
export const acotar = (iso, min, max) => (min && iso < min ? min : max && iso > max ? max : iso);
// Opciones que coinciden con lo buscado: todas las palabras, sin importar tildes ni mayúsculas.
export function filtrarOpciones(lista, q) {
  const p = plano(q).split(/\s+/).filter(Boolean);
  return p.length ? lista.filter(o => { const t = plano(o.t); return p.every(w => t.includes(w)); }) : lista;
}

/* ---------- en la página ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CUAL = 'select:not([data-ctl]):not([multiple]):not([size]):not([data-nativo]), input[type=date]:not([data-ctl]):not([data-nativo]), input[type=file]:not([data-ctl]):not([data-nativo])';
const ESPEJO = ['aria-invalid', 'aria-describedby', 'aria-required', 'disabled'];
let ICO = () => '', HOY = () => { const t = new Date(); return isoDe(t.getFullYear(), t.getMonth(), t.getDate()); };
let abierto = null, n = 0, iniciado = false;
const nid = p => `ctl-${p}${++n}`;
const tactil = () => typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;

export function iniciarControles(op = {}) {
  if (op.ico) ICO = op.ico; if (op.hoy) HOY = op.hoy;
  if (iniciado) return; iniciado = true;
  mejorar(document.body);
  new MutationObserver(ms => { for (const m of ms) for (const x of m.addedNodes) if (x.nodeType === 1) mejorar(x); }).observe(document.body, { childList: true, subtree: true });
  // Un toque o clic fuera cierra lo que esté abierto, sin mover el foco.
  document.addEventListener('pointerdown', e => { if (abierto && !abierto.contiene(e.target)) abierto.cerrar(false); }, true);
  addEventListener('resize', () => abierto?.ubicar());
  addEventListener('scroll', e => { if (abierto && !abierto.pop.contains(e.target)) abierto.ubicar(); }, true);
}
export function mejorar(root) {
  const lista = root.matches?.(CUAL) ? [root] : [...(root.querySelectorAll?.(CUAL) || [])];
  for (const el of lista) el.tagName === 'SELECT' ? selector(el) : el.type === 'file' ? archivo(el) : fecha(el);
}
const avisar = el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
function etiquetaDe(el) { return el.id ? [...document.getElementsByTagName('label')].find(l => l.htmlFor === el.id) : null; }
const nombreDe = el => (etiquetaDe(el)?.textContent || el.getAttribute('aria-label') || el.title || '').replace(/\s*\*\s*$/, '').replace(/\s+/g, ' ').trim();

// Pone el control nuevo en el lugar del original. El original queda dentro, invisible y fuera del tabulador,
// pero sigue en el formulario (con su nombre, su valor y sus reglas).
function envolver(el, clase) {
  const foco = document.activeElement === el;
  el.dataset.ctl = '1';
  const w = document.createElement('div'); w.className = 'ctl ' + clase;
  const st = el.getAttribute('style'); if (st) { w.setAttribute('style', st); el.removeAttribute('style'); }
  el.replaceWith(w); w.append(el);
  el.classList.add('ctl-nativo'); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
  return { w, foco };
}
// El aviso de error, la ayuda y lo obligatorio que la app pone en el original se copian al control visible.
function espejo(el, vis) {
  const copiar = () => {
    for (const a of ESPEJO) { const v = el.getAttribute(a); if (a === 'disabled') { vis.forEach(x => (x.disabled = el.disabled)); continue; } v == null ? vis[0].removeAttribute(a) : vis[0].setAttribute(a, v); }
    vis[0].closest('.ctl')?.classList.toggle('ctl-error', el.getAttribute('aria-invalid') === 'true');
    if (el.required) vis[0].setAttribute('aria-required', 'true');
  };
  copiar(); new MutationObserver(copiar).observe(el, { attributes: true, attributeFilter: [...ESPEJO, 'required'] });
  el.addEventListener('focus', () => vis[0].focus());   // la app enfoca el original (por ejemplo, el primer campo con error)
}
// Si la app cambia el valor por código, el control visible se entera.
function vigilarValor(el, alCambiar) {
  for (const p of ['value', 'selectedIndex']) {
    const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), p); if (!d?.set) continue;
    Object.defineProperty(el, p, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); alCambiar(); } });
  }
  el.addEventListener('input', alCambiar); el.addEventListener('change', alCambiar);
  el.form?.addEventListener('reset', () => setTimeout(alCambiar));
}
function popup(clase, w, alCerrar) {
  abierto?.cerrar(false);
  const pop = document.createElement('div'); pop.className = 'ctl-pop ' + clase;
  document.body.append(pop);
  const st = { pop, contiene: x => pop.contains(x) || w.contains(x), cerrar: f => { if (abierto !== st) return; abierto = null; pop.remove(); alCerrar(f); }, ubicar: () => ubicar(pop, w) };
  abierto = st; return st;
}
function ubicar(pop, w) {
  const r = w.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, m = 8;
  const ancho = Math.min(pop.dataset.ancho ? +pop.dataset.ancho : Math.min(Math.max(r.width, +(pop.dataset.min || 0)), Math.max(r.width, 440)), vw - 2 * m);
  pop.style.width = ancho + 'px';
  pop.style.left = Math.max(m, Math.min(r.left, vw - ancho - m)) + 'px';
  const abajo = vh - r.bottom - m - 6, arriba = r.top - m - 6, alto = pop.scrollHeight;
  const sube = alto > abajo && arriba > abajo;
  const tope = Math.max(160, sube ? arriba : abajo);
  pop.style.setProperty('--alto-max', Math.min(tope, +(pop.dataset.max || 420)) + 'px');
  const h = Math.min(pop.offsetHeight || alto, tope);
  pop.style.top = (sube ? Math.max(m, r.top - 6 - h) : r.bottom + 6) + 'px';
}
function atrapar(e, pop) {   // el tabulador da la vuelta dentro del calendario
  const f = [...pop.querySelectorAll('button:not([disabled]),input,[tabindex="0"]')].filter(x => x.tabIndex >= 0);
  if (!f.length) return; const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
}

/* ---------- fecha ---------- */
function fecha(el) {
  const { w, foco } = envolver(el, 'ctl-fecha');
  const t = document.createElement('input');
  Object.assign(t, { type: 'text', className: 'ctl-txt', inputMode: 'numeric', autocomplete: 'off', spellcheck: false, placeholder: 'dd-mm-aaaa', id: el.id ? el.id + '-t' : nid('t') });
  t.setAttribute('autocapitalize', 'off');
  const b = document.createElement('button');
  Object.assign(b, { type: 'button', className: 'ctl-abrir', innerHTML: ICO('calendario') });
  b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
  w.prepend(t, b);
  const l = etiquetaDe(el); if (l) l.htmlFor = t.id; else if (el.getAttribute('aria-label')) t.setAttribute('aria-label', el.getAttribute('aria-label'));
  const nombre = nombreDe(el) || 'Fecha';
  b.setAttribute('aria-label', `Elegir ${nombre.toLowerCase()} en el calendario`);
  const malo = 'Escribe la fecha como día-mes-año, por ejemplo 15-12-2026.';
  const pintar = () => { if (document.activeElement !== t || !t.dataset.escrito) t.value = mostrarFecha(el.value); if (el.value) { delete t.dataset.malo; el.setCustomValidity(''); } };
  vigilarValor(el, pintar); pintar(); espejo(el, [t, b]);
  // Lo escrito se guarda al salir del campo o con Enter; mientras se escribe no se toca.
  const guardar = () => {
    const iso = leerFecha(t.value); delete t.dataset.escrito;
    if (iso === null) { t.dataset.malo = '1'; el.setCustomValidity(malo); if (el.value) { el.value = ''; } avisar(el); return; }
    delete t.dataset.malo; el.setCustomValidity('');
    if (iso !== el.value) { el.value = iso; avisar(el); } else pintar();
  };
  t.addEventListener('input', e => { e.stopPropagation(); t.dataset.escrito = '1'; });
  t.addEventListener('change', e => { e.stopPropagation(); guardar(); });
  t.addEventListener('focusout', e => e.stopPropagation());
  t.addEventListener('keydown', e => {
    if (e.key === 'Enter' && t.dataset.escrito) { guardar(); if (t.form) e.preventDefault(); }
    else if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); abrirCalendario(); }
  });
  b.addEventListener('click', () => (abierto?.w === w ? abierto.cerrar(true) : abrirCalendario()));
  if (foco) t.focus();

  function abrirCalendario() {
    if (t.dataset.escrito) guardar();
    const min = esIso(el.min) ? el.min : '', max = esIso(el.max) ? el.max : '', hoy = HOY();
    let vista = 'dias', cursor = acotar(el.value || hoy, min, max);
    const st = popup('ctl-cal', w, f => { b.setAttribute('aria-expanded', 'false'); if (f) b.focus(); });
    st.w = w; const pop = st.pop; pop.dataset.ancho = 328; pop.dataset.max = 560;
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', `Elegir ${nombre.toLowerCase()}`);
    b.setAttribute('aria-expanded', 'true');
    const fuera = iso => (min && iso < min) || (max && iso > max);
    const mesFuera = (a, m) => (min && isoDe(a, m, diasDelMes(a, m)) < min) || (max && isoDe(a, m, 1) > max);
    const anioFuera = a => (min && `${a}-12-31` < min) || (max && `${a}-01-01` > max);
    const cab = (prev, txt, sig, tit, accion) => `<div class="cal-cab">
      <button type="button" class="cal-nav" data-c="${prev[0]}" aria-label="${prev[1]}">${ICO('anterior')}</button>
      ${accion ? `<button type="button" class="cal-tit" data-c="${accion}" aria-label="${esc(tit)}">${esc(txt)}${ICO('desplegar')}</button>` : `<span class="cal-tit" aria-live="polite">${esc(txt)}</span>`}
      <button type="button" class="cal-nav" data-c="${sig[0]}" aria-label="${sig[1]}">${ICO('siguiente')}</button></div>`;
    const pie = `<div class="cal-pie"><button type="button" class="sec" data-c="limpiar"${el.value ? '' : ' disabled'}>Limpiar</button>
      <button type="button" class="sec" data-c="hoy"${fuera(hoy) ? ' disabled' : ''}>Hoy</button></div>`;
    function pintarCal(enfocar) {
      const [a, m] = partes(cursor);
      if (vista === 'dias') {
        const filas = semanas(a, m).map(s => `<tr>${s.map(d => {
          const c = ['cal-dia', d.slice(5, 7) !== pad(m + 1) && 'fuera', d === hoy && 'hoy', d === el.value && 'sel'].filter(Boolean).join(' ');
          return `<td><button type="button" class="${c}" data-d="${d}" tabindex="${d === cursor ? 0 : -1}" aria-label="${fechaLarga(d)}${d === hoy ? ', hoy' : ''}"${d === el.value ? ' aria-pressed="true"' : ''}${d === hoy ? ' aria-current="date"' : ''}${fuera(d) ? ' disabled' : ''}>${+d.slice(8)}</button></td>`;
        }).join('')}</tr>`).join('');
        pop.innerHTML = cab(['mes-', 'Mes anterior'], `${MESES[m][0].toUpperCase() + MESES[m].slice(1)} ${a}`, ['mes+', 'Mes siguiente'], `${MESES[m]} de ${a}. Elegir otro mes o año`, 'meses') +
          `<table class="cal-tabla"><caption class="sr">${MESES[m]} de ${a}</caption><thead><tr>${DIAS_C.map((x, i) => `<th scope="col" abbr="${DIAS[i]}">${x}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table>` + pie;
      } else if (vista === 'meses') {
        pop.innerHTML = cab(['anio-', 'Año anterior'], String(a), ['anio+', 'Año siguiente'], `${a}. Elegir otro año`, 'anios') +
          `<div class="cal-rejilla">${MESES_C.map((x, i) => `<button type="button" class="cal-op${i === m ? ' sel' : ''}${hoy.slice(0, 7) === isoDe(a, i, 1).slice(0, 7) ? ' hoy' : ''}" data-m="${i}" tabindex="${i === m ? 0 : -1}" aria-label="${MESES[i]} de ${a}"${i === m ? ' aria-pressed="true"' : ''}${mesFuera(a, i) ? ' disabled' : ''}>${x}</button>`).join('')}</div>` + pie;
      } else {
        const ini = a - (a % 12);
        pop.innerHTML = cab(['dec-', '12 años antes'], `${ini} – ${ini + 11}`, ['dec+', '12 años después'], '', '') +
          `<div class="cal-rejilla">${Array.from({ length: 12 }, (_, i) => ini + i).map(y => `<button type="button" class="cal-op${y === a ? ' sel' : ''}${+hoy.slice(0, 4) === y ? ' hoy' : ''}" data-y="${y}" tabindex="${y === a ? 0 : -1}"${y === a ? ' aria-pressed="true"' : ''}${anioFuera(y) ? ' disabled' : ''}>${y}</button>`).join('')}</div>` + pie;
      }
      st.ubicar();
      if (enfocar) (pop.querySelector('[tabindex="0"]:not([disabled])') || pop.querySelector('button:not([disabled])'))?.focus();
    }
    const ir = (iso, enfocar = true) => { cursor = acotar(iso, min, max); pintarCal(enfocar); };
    const elegir = iso => { if (fuera(iso)) return; st.cerrar(true); if (iso !== el.value) { el.value = iso; avisar(el); } };
    pop.addEventListener('click', e => {
      const x = e.target.closest('button'); if (!x || x.disabled) return;
      const [a, m] = partes(cursor);
      if (x.dataset.d) return elegir(x.dataset.d);
      if (x.dataset.m) { cursor = acotar(isoDe(a, +x.dataset.m, Math.min(+cursor.slice(8), diasDelMes(a, +x.dataset.m))), min, max); vista = 'dias'; return pintarCal(true); }
      if (x.dataset.y) { cursor = acotar(isoDe(+x.dataset.y, m, Math.min(+cursor.slice(8), diasDelMes(+x.dataset.y, m))), min, max); vista = 'meses'; return pintarCal(true); }
      const c = x.dataset.c, foco = () => pop.querySelector(`[data-c="${c}"]`)?.focus();
      if (c === 'hoy') return elegir(hoy);
      if (c === 'limpiar') { st.cerrar(true); delete t.dataset.malo; el.setCustomValidity(''); if (el.value) { el.value = ''; avisar(el); } return; }
      if (c === 'meses') { vista = 'meses'; return pintarCal(true); }
      if (c === 'anios') { vista = 'anios'; return pintarCal(true); }
      const paso = { 'mes-': [-1, 'm'], 'mes+': [1, 'm'], 'anio-': [-12, 'm'], 'anio+': [12, 'm'], 'dec-': [-144, 'm'], 'dec+': [144, 'm'] }[c];
      if (paso) { cursor = sumarMeses(cursor, paso[0]); pintarCal(false); foco(); }   // el foco queda en la flecha: se puede seguir avanzando
    });
    pop.addEventListener('keydown', e => {
      const k = e.key, x = e.target;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); return st.cerrar(true); }
      if (k === 'Tab') { e.stopPropagation(); return atrapar(e, pop); }
      if (x.dataset?.d) {
        const mov = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k];
        if (mov) { e.preventDefault(); return ir(sumarDias(cursor, mov)); }
        if (k === 'Home') { e.preventDefault(); return ir(sumarDias(cursor, -diaSemana(cursor))); }
        if (k === 'End') { e.preventDefault(); return ir(sumarDias(cursor, 6 - diaSemana(cursor))); }
        if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); return ir(sumarMeses(cursor, (k === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1))); }
      }
      if (x.dataset?.m || x.dataset?.y) {
        const mov = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[k]; if (!mov) return;
        e.preventDefault(); const bs = [...pop.querySelectorAll('.cal-op')], i = bs.indexOf(x), j = Math.max(0, Math.min(bs.length - 1, i + mov));
        bs.forEach((y, n) => (y.tabIndex = n === j ? 0 : -1)); bs[j].focus();
      }
    });
    pintarCal(true);
  }
}

/* ---------- lista de opciones ---------- */
function selector(el) {
  const { w, foco } = envolver(el, 'ctl-sel');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ctl-btn'; b.id = el.id ? el.id + '-b' : nid('b');
  // Botón con papel de «combobox» de solo elección (patrón ARIA): se anuncia con su etiqueta, lo elegido y si es obligatorio o tiene error.
  b.setAttribute('role', 'combobox'); b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
  b.innerHTML = `<span class="ctl-v"></span>${ICO('desplegar')}`;
  const l = etiquetaDe(el); if (l) { l.id ||= nid('e'); b.setAttribute('aria-labelledby', l.id); } else b.setAttribute('aria-label', nombreDe(el) || 'Opciones');
  w.prepend(b);
  const v = b.firstChild;
  const pintar = () => {
    const o = el.selectedOptions?.[0] || el.options[el.selectedIndex];
    v.textContent = o ? o.text : ''; w.classList.toggle('ctl-vacio', !el.value);
  };
  vigilarValor(el, pintar); pintar(); espejo(el, [b]);
  new MutationObserver(pintar).observe(el, { childList: true, subtree: true, characterData: true });
  b.addEventListener('click', () => (abierto?.w === w ? abierto.cerrar(true) : abrirLista()));
  b.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp'].includes(e.key) || (e.key === 'Enter' && !abierto)) { e.preventDefault(); if (abierto?.w !== w) abrirLista(); } });
  if (foco) b.focus();

  function abrirLista() {
    const todas = [...el.options].filter(o => !o.hidden).map(o => ({ v: o.value, t: o.text.trim(), dis: o.disabled }));
    const conBuscar = todas.length >= BUSCAR_DESDE, nombre = nombreDe(el) || 'Opciones', lid = nid('l');
    const st = popup('ctl-lista', w, f => { b.setAttribute('aria-expanded', 'false'); b.removeAttribute('aria-controls'); if (f) b.focus(); });
    st.w = w; const pop = st.pop; pop.dataset.min = 220; pop.dataset.max = 380;
    pop.innerHTML = (conBuscar ? `<div class="ctl-bus">${ICO('buscar')}<input type="search" class="ctl-q" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${lid}" aria-label="Buscar en ${esc(nombre)}" placeholder="Buscar…" autocomplete="off" spellcheck="false" enterkeyhint="done"></div>` : '') +
      `<ul class="ctl-ops" role="listbox" id="${lid}" aria-label="${esc(nombre)}" tabindex="${conBuscar ? -1 : 0}"></ul><p class="ctl-nada" hidden>Nada coincide con lo escrito. Prueba con otra palabra.</p><p class="sr" role="status"></p>`;
    b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-controls', lid);
    const q = pop.querySelector('.ctl-q'), ul = pop.querySelector('ul'), nada = pop.querySelector('.ctl-nada'), voz = pop.querySelector('[role=status]');
    let vis = todas, act = Math.max(0, todas.findIndex(o => o.v === el.value)), letras = '', tLetras = 0;
    const foco = () => (q && !tactil() ? q : ul);
    function pintarOps() {
      ul.innerHTML = vis.map((o, i) => `<li role="option" id="${lid}-${i}" data-i="${i}" class="${[i === act && 'act', o.dis && 'dis', o.v === el.value && 'sel'].filter(Boolean).join(' ')}" aria-selected="${o.v === el.value}"${o.dis ? ' aria-disabled="true"' : ''}><span>${esc(o.t)}</span>${o.v === el.value ? ICO('listo') : ''}</li>`).join('');
      nada.hidden = vis.length > 0;
      marcar(true);
    }
    function marcar(desplazar) {
      ul.querySelectorAll('.act').forEach(x => x.classList.remove('act'));
      const li = ul.querySelector(`[data-i="${act}"]`);
      for (const x of [q, ul]) x && (li ? x.setAttribute('aria-activedescendant', li.id) : x.removeAttribute('aria-activedescendant'));
      if (li) { li.classList.add('act'); if (desplazar) li.scrollIntoView?.({ block: 'nearest' }); }
    }
    const mover = d => { if (!vis.length) return; let i = act; for (let k = 0; k < vis.length; k++) { i = Math.max(0, Math.min(vis.length - 1, i + (k ? Math.sign(d) : d))); if (!vis[i].dis) break; } act = i; marcar(true); };
    const elegir = i => { const o = vis[i]; if (!o || o.dis) return; st.cerrar(true); if (el.value !== o.v) { el.value = o.v; avisar(el); } };
    ul.addEventListener('pointermove', e => { const li = e.target.closest('li'); if (li && +li.dataset.i !== act) { act = +li.dataset.i; marcar(false); } });
    ul.addEventListener('click', e => { const li = e.target.closest('li'); if (li) elegir(+li.dataset.i); });
    q?.addEventListener('input', e => {
      e.stopPropagation(); vis = filtrarOpciones(todas, q.value);
      act = Math.max(0, vis.findIndex(o => o.v === el.value)); pintarOps();
      voz.textContent = !q.value ? '' : vis.length === 1 ? '1 opción.' : `${vis.length} opciones.`;
    });
    pop.addEventListener('keydown', e => {
      const k = e.key;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); return st.cerrar(true); }
      if (k === 'Tab') { e.preventDefault(); e.stopPropagation(); return st.cerrar(true); }
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); return mover(k === 'ArrowDown' ? 1 : -1); }
      if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); return mover(k === 'PageDown' ? 8 : -8); }
      if ((k === 'Home' || k === 'End') && e.target === ul && vis.length) { e.preventDefault(); act = k === 'Home' ? 0 : vis.length - 1; return marcar(true); }
      if (k === 'Enter' || (k === ' ' && e.target === ul)) { e.preventDefault(); return elegir(act); }
      if (e.target === ul && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {   // escribir la primera letra salta a esa opción
        clearTimeout(tLetras); letras += plano(k); tLetras = setTimeout(() => (letras = ''), 700);
        const i = vis.findIndex((o, j) => j > (letras.length === 1 ? act : act - 1) && plano(o.t).startsWith(letras)), j = i >= 0 ? i : vis.findIndex(o => plano(o.t).startsWith(letras));
        if (j >= 0) { act = j; marcar(true); }
      }
    });
    pintarOps(); st.ubicar(); foco().focus();
  }
}

/* ---------- archivo ---------- */
// El campo del navegador sigue recibiendo el foco y los archivos; solo se cambia lo que se ve: un botón en español
// y el nombre de lo elegido. El texto del botón dice qué se puede adjuntar.
export function textoArchivo(accept, multiple, carpeta) {
  if (carpeta) return 'Elegir carpeta';
  const a = String(accept || '').toLowerCase(), img = /image/.test(a), pdf = /pdf/.test(a), hoja = /csv|sheet|excel|xls/.test(a);
  const que = img && pdf ? 'foto o PDF' : img ? 'foto' : pdf ? 'PDF' : hoja ? 'planilla' : 'archivo';
  return multiple ? `Elegir ${que === 'foto o PDF' ? 'fotos o PDF' : que === 'foto' ? 'fotos' : que === 'archivo' ? 'archivos' : que + 's'}` : `Elegir ${que}`;
}
export const nombreArchivos = (lista, carpeta) => !lista?.length ? (carpeta ? 'Ninguna carpeta elegida' : 'Ningún archivo elegido') : carpeta ? `${String(lista[0].webkitRelativePath || '').split('/')[0] || 'Carpeta'}: ${lista.length} ${lista.length === 1 ? 'archivo' : 'archivos'}` : lista.length === 1 ? lista[0].name : `${lista.length} archivos elegidos`;
function archivo(el) {
  const foco = document.activeElement === el;
  el.dataset.ctl = '1'; el.id ||= nid('f');
  const w = document.createElement('div'); w.className = 'ctl ctl-archivo';
  el.replaceWith(w); w.append(el);
  const b = document.createElement('label'); b.htmlFor = el.id; b.className = 'ctl-arch-btn'; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = `${ICO('adjuntar')}<span>${esc(textoArchivo(el.accept, el.multiple, el.webkitdirectory))}</span>`;
  const nom = document.createElement('span'); nom.className = 'ctl-arch-nom'; nom.setAttribute('aria-hidden', 'true');
  w.append(b, nom);
  const pintar = () => { nom.textContent = nombreArchivos(el.files, el.webkitdirectory); w.classList.toggle('ctl-vacio', !el.files?.length); };
  el.addEventListener('change', pintar); el.form?.addEventListener('reset', () => setTimeout(pintar)); pintar();
  const copiar = () => w.classList.toggle('ctl-error', el.getAttribute('aria-invalid') === 'true');
  new MutationObserver(copiar).observe(el, { attributes: true, attributeFilter: ['aria-invalid'] }); copiar();
  if (foco) el.focus();
}

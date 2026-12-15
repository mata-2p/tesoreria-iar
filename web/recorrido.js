// Recorrido guiado: muestra una parte de la pantalla a la vez, la ilumina y la explica en una frase.
// Sin dependencias. Se maneja con el teclado (Tab, Enter, flechas, Esc), se puede saltar en cualquier momento
// y no depende del color: la parte que se explica queda dentro de un marco.
// «Siguiente» no cambia de lugar entre un paso y otro: quien toca dos veces seguidas no retrocede sin querer.
let act = null;

export const recorridoActivo = () => !!act;

// paradas: [{ sel, titulo, texto }]. Las que no están en pantalla se omiten. Devuelve cuántas quedaron.
// alCerrar(completo) se llama al terminar o al saltar. fondo: lo que deja de responder mientras dura el recorrido.
export function iniciarRecorrido(paradas, { alCerrar, fondo = [] } = {}) {
  cerrarRecorrido(false);
  const visible = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const l = (paradas || []).map(p => ({ ...p, el: document.querySelector(p.sel) })).filter(p => visible(p.el));
  if (!l.length) return 0;
  const capa = document.createElement('div');
  capa.className = 'rec';
  capa.innerHTML = `<div class="rec-foco" aria-hidden="true"></div>
    <section class="rec-caja" role="dialog" aria-modal="true" aria-labelledby="rec-t" aria-describedby="rec-x" tabindex="-1">
      <div class="rec-c"><p class="rec-n" id="rec-n"></p><button type="button" class="lnk" data-rec="fin">Saltar el recorrido</button></div>
      <h2 id="rec-t"></h2><p id="rec-x"></p>
      <div class="rec-b"><button type="button" class="sec" data-rec="ant">Anterior</button><button type="button" data-rec="sig">Siguiente</button></div>
    </section>`;
  document.body.append(capa);
  const inertes = fondo.map(q => document.querySelector(q)).filter(e => e && !e.hasAttribute('inert'));
  inertes.forEach(e => e.setAttribute('inert', ''));
  act = { l, i: 0, capa, volver: document.activeElement, alCerrar, inertes };
  capa.addEventListener('click', e => { const b = e.target.closest('[data-rec]'); if (!b) return; if (b.dataset.rec === 'fin') cerrarRecorrido(false); else mover(b.dataset.rec === 'sig' ? 1 : -1); });
  document.addEventListener('keydown', tecla, true);
  addEventListener('resize', ubicar); addEventListener('scroll', ubicar, true);
  mostrar();
  return l.length;
}

export function cerrarRecorrido(completo) {
  if (!act) return;
  const a = act; act = null;
  document.removeEventListener('keydown', tecla, true);
  removeEventListener('resize', ubicar); removeEventListener('scroll', ubicar, true);
  a.inertes.forEach(e => e.removeAttribute('inert'));
  a.capa.remove();
  if (a.volver && document.contains(a.volver)) a.volver.focus?.();
  a.alCerrar?.(!!completo);
}

function mover(d) {
  if (!act) return;
  if (act.i + d >= act.l.length) { cerrarRecorrido(true); return; }
  act.i = Math.max(0, act.i + d); mostrar();
}

function tecla(e) {
  if (!act) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarRecorrido(false); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); mover(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); mover(-1); }
  else if (e.key === 'Tab') {          // el foco no sale de la explicación
    const bs = [...act.capa.querySelectorAll('button:not([hidden])')], i = bs.indexOf(document.activeElement);
    e.preventDefault(); bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
  }
}

function mostrar() {
  const { l, i, capa } = act, p = l[i], q = s => capa.querySelector(s);
  q('#rec-n').textContent = `Paso ${i + 1} de ${l.length}`;
  q('#rec-t').textContent = p.titulo; q('#rec-x').textContent = p.texto;
  q('[data-rec=ant]').hidden = i === 0;
  q('[data-rec=sig]').textContent = i === l.length - 1 ? 'Listo' : 'Siguiente';
  q('[data-rec=fin]').hidden = i === l.length - 1;
  // Sin animación: respeta a quien pidió menos movimiento. Un bloque alto se lleva arriba para que la explicación quepa debajo.
  p.el.scrollIntoView({ block: p.el.getBoundingClientRect().height > window.innerHeight * 0.3 ? 'start' : 'center', inline: 'nearest' });
  ubicar();
  q('[data-rec=sig]').focus();
  const vivo = document.getElementById('vivo'); if (vivo) vivo.textContent = `Paso ${i + 1} de ${l.length}. ${p.titulo}. ${p.texto}`;
}

// El marco rodea la parte explicada; la explicación va debajo si cabe, si no arriba, y nunca sale de la pantalla.
function ubicar() {
  if (!act) return;
  const { l, i, capa } = act, foco = capa.querySelector('.rec-foco'), caja = capa.querySelector('.rec-caja');
  if (!document.contains(l[i].el)) l[i].el = document.querySelector(l[i].sel) || l[i].el;     // la pantalla se volvió a dibujar: se busca de nuevo
  const r = l[i].el.getBoundingClientRect();
  const W = document.documentElement.clientWidth, H = window.innerHeight, m = 6, g = 12;
  const x = Math.max(4, r.left - m), y = Math.max(4, r.top - m), w = Math.min(W - 4, r.right + m) - x, h = Math.min(H - 4, r.bottom + m) - y;
  Object.assign(foco.style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
  const cw = Math.min(400, W - 2 * g); caja.style.width = cw + 'px';
  const ch = caja.offsetHeight, abajo = y + h + g, arriba = y - g - ch;
  const top = abajo + ch <= H - g ? abajo : arriba >= g ? arriba : (y + h / 2 < H / 2 ? H - g - ch : g);
  Object.assign(caja.style, { left: Math.max(g, Math.min(x, W - g - cw)) + 'px', top: Math.max(g, top) + 'px' });
}

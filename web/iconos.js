// Íconos propios de la app. Trazos simples sobre una grilla de 24, del color del texto que acompañan.
// Un ícono nunca va solo: siempre lleva su palabra al lado. Por eso se oculta a los lectores de pantalla (aria-hidden),
// que leen la palabra. No se carga ningún ícono de otro sitio: todos están escritos aquí.
// El trazo, las puntas redondas y el tamaño los pone la clase .ico de styles.css.
const TRAZOS = {
  // secciones del menú
  inicio: '<path d="M4 11 12 4.5 20 11"/><path d="M6 9.8v9.7h12V9.8"/><path d="M10 19.5v-5.2h4v5.2"/>',
  registrar: '<path d="M5 19l.9-3.8 9.9-9.9a1.6 1.6 0 0 1 2.3 0l.6.6a1.6 1.6 0 0 1 0 2.3L8.8 18.1z"/><path d="M14.2 6.9l2.9 2.9"/>',
  libro: '<path d="M12 7.2C10 5.9 7.5 5.4 4.5 5.7v12c3-.3 5.5.2 7.5 1.5 2-1.3 4.5-1.8 7.5-1.5v-12c-3-.3-5.5.2-7.5 1.5z"/><path d="M12 7.2v12"/>',
  control: '<path d="M12 3.8 5.5 6.2v5.3c0 4 2.6 7.1 6.5 8.7 3.9-1.6 6.5-4.7 6.5-8.7V6.2z"/><path d="m9.2 11.8 2 2 3.6-3.8"/>',
  ajustes: '<path d="M4.5 7h8M16.5 7h3M4.5 12h3M11.5 12h8M4.5 17h6M14.5 17h5"/><circle cx="14.5" cy="7" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="12.5" cy="17" r="2"/>',
  // pantallas
  guia: '<circle cx="12" cy="12" r="8.5"/><path d="m15.2 8.8-1.9 4.5-4.5 1.9 1.9-4.5z"/>',
  ofrendas: '<rect x="3.5" y="7" width="17" height="10" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.8 12h.2M17 12h.2"/>',
  recibos: '<path d="M6.5 3.8h11v16.4l-2.75-1.7L12 20.2l-2.75-1.7L6.5 20.2z"/><path d="M9.5 8.3h5M9.5 11.8h5M9.5 15.3h2.5"/>',
  saldos: '<path d="M12 5v14.5M8 19.5h8M5.5 8.5 12 6.5l6.5 2"/><path d="M3 14 5.5 8.5 8 14a2.5 2.5 0 0 1-5 0z"/><path d="M16 14l2.5-5.5L21 14a2.5 2.5 0 0 1-5 0z"/>',
  obligaciones: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8.5 14.5h7"/>',
  inventario: '<path d="M12 3.8 19.5 7.6v8.8L12 20.2 4.5 16.4V7.6z"/><path d="M4.5 7.6 12 11.4l7.5-3.8M12 11.4v8.8"/><path d="m8.2 5.7 7.5 3.8"/>',
  metas: '<path d="M6 20.5V4"/><path d="M6 5h11.5L15 8.5l2.5 3.5H6"/>',
  acuerdos: '<path d="M7 3.5h6.5L18 8v12.5H7z"/><path d="M13.5 3.5V8H18"/><path d="M9.5 12h5"/><path d="M9.5 16.2q1.25-2.4 2.5 0t2.5 0"/>',
  aprobar: '<circle cx="12" cy="12" r="8.5"/><path d="m8.4 12.3 2.5 2.5 4.7-5"/>',
  cierre: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><path d="M12 14.5v1.5"/>',
  balance: '<path d="M4 19.5h16"/><rect x="5.5" y="13" width="3.4" height="6.5" rx=".8"/><rect x="10.3" y="6" width="3.4" height="13.5" rx=".8"/><rect x="15.1" y="10" width="3.4" height="9.5" rx=".8"/>',
  revision: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  cartola: '<path d="M3.5 9.5 12 4.5l8.5 5z"/><path d="M6.5 12.5V17M10.2 12.5V17M13.8 12.5V17M17.5 12.5V17M4.5 19.8h15"/>',
  bitacora: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3 1.9"/>',
  personas: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.4-3.2 2.6-5 5.5-5s5.1 1.8 5.5 5"/><circle cx="16.8" cy="9.3" r="2.4"/><path d="M16.5 14.2c2.3.2 3.7 1.8 4 4.3"/>',
  config: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.64 5.64l1.76 1.76M16.6 16.6l1.76 1.76M5.64 18.36l1.76-1.76M16.6 7.4l1.76-1.76"/>',
  cuenta: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="10" r="2.8"/><path d="M6.8 18.3c1-2.3 2.9-3.5 5.2-3.5s4.2 1.2 5.2 3.5"/>',
  mios: '<path d="M12 19.5C6.5 15.5 4 12.7 4 9.7a4.2 4.2 0 0 1 8-1.8 4.2 4.2 0 0 1 8 1.8c0 3-2.5 5.8-8 9.8z"/>',
  // acciones
  movimiento: '<path d="M8 19V5.5M4.8 8.7 8 5.5l3.2 3.2"/><path d="M16 5v13.5M12.8 15.3 16 18.5l3.2-3.2"/>',
  ayuda: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.6a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.3 1-1.3 2"/><path d="M12 16.7v.2"/>',
  salir: '<path d="M13.5 4.5H6.5v15h7"/><path d="M10.5 12H20M16.8 8.8 20 12l-3.2 3.2"/>',
  mostrar: '<path d="M3 12c2.2-3.7 5.2-5.5 9-5.5s6.8 1.8 9 5.5c-2.2 3.7-5.2 5.5-9 5.5S5.2 15.7 3 12z"/><circle cx="12" cy="12" r="2.7"/>',
  mas: '<path d="M12 5.5v13M5.5 12h13"/>',
  // controles: fecha y listas de opciones (van dentro de un botón que ya tiene nombre)
  calendario: '<rect x="4" y="5.5" width="16" height="14" rx="2.2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  desplegar: '<path d="m7 10 5 5 5-5"/>',
  anterior: '<path d="m14.5 6-6 6 6 6"/>',
  siguiente: '<path d="m9.5 6 6 6-6 6"/>',
  listo: '<path d="m5.5 12.5 4.2 4.2 8.8-9.4"/>',
  buscar: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4 4"/>',
  adjuntar: '<path d="M17.5 11.5 11 18a4.2 4.2 0 0 1-6-6l7.2-7.2a2.8 2.8 0 0 1 4 4l-7 7a1.4 1.4 0 0 1-2-2l6.4-6.4"/>'
};
// Cada pantalla usa el ícono de su nombre; estas comparten uno
const ALIAS = { recibo: 'recibos', conteo: 'ofrendas' };

export const ICONOS = Object.keys(TRAZOS);
export const hayIcono = n => !!TRAZOS[ALIAS[n] || n];
// ico('libro') → el dibujo, listo para ir antes de su palabra. Un nombre que no existe no dibuja nada.
export const ico = n => { const t = TRAZOS[ALIAS[n] || n]; return t ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${t}</svg>` : ''; };

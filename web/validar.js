// Validaciones y mensajes en español. No usa la página ni la red: se prueba con `node --test tests/validar.test.mjs`.
// La app valida aquí antes de enviar; la base de datos aplica las mismas reglas (supabase/schema.sql) por si alguien la llama directo.

/* ---------- límites (los mismos de las reglas ck_*_largo, ck_*_tope y ck_*_rango de la base) ---------- */
export const MONTO_MAX = 99_999_999_999;
export const FECHA_MIN = '2000-01-01';
export const FECHA_MAX = '2100-12-31';
// tabla.columna -> largo máximo. tests/validar.test.mjs comprueba que coincida con supabase/schema.sql.
export const LARGOS_BD = {
  'config.iglesia': 120, 'config.url_publica': 200, 'fondos.nombre': 60, 'categorias.nombre': 80,
  'personas.nombre': 120, 'personas.email': 254, 'personas.telefono': 20, 'personas.cargo': 80, 'personas.consentimiento_medio': 120,
  'custodias.nombre': 80, 'custodias.notas': 500, 'acuerdos.numero': 40, 'acuerdos.materia': 500,
  'obligaciones.nombre': 120, 'obligaciones.acreedor': 120, 'obligaciones.documento': 120, 'obligaciones.notas': 1000,
  'anulaciones.motivo': 500, 'anulaciones.nota': 500, 'conteos.reunion': 80, 'conteos.observaciones': 500, 'recibos.glosa': 300,
  'movimientos.glosa': 300, 'movimientos.folio_original': 40, 'movimientos.nota_aprobacion': 500, 'movimientos.entrega_nota': 500,
  'movimientos.justificacion': 500, 'movimientos.conciliado_nota': 500, 'arqueos.nota': 500,
  'observaciones.referencia': 120, 'observaciones.texto': 2000, 'observacion_respuestas.texto': 2000,
  'cartola_lineas.descripcion': 500, 'cartola_lineas.documento': 120, 'cartola_lineas.nota': 500,
  'adjuntos.nombre': 255, 'adjuntos.numero': 60, 'adjuntos.emisor': 120, 'adjuntos.path': 400
};
// Largo máximo de cada campo de formulario: «formulario:campo» si difiere del valor general del campo.
export const LARGOS = {
  glosa: 300, motivo: 500, nota: 500, notas: 500, obs: 500, texto: 2000, materia: 500, numero: 40, ref: 120, justificacion: 500,
  nombre: 120, n: 120, cargo: 80, email: 254, e: 254, telefono: 20, rut: 12, consent_medio: 120, iglesia: 120, url: 200,
  acreedor: 120, documento: 120, doc_numero: 60, doc_emisor: 120, reunion: 80,
  'fondo:nombre': 60, 'categoria:nombre': 80, 'custodia:nombre': 80, 'oblig:notas': 1000
};
export const largoDe = (formulario, campo) => LARGOS[`${formulario}:${campo}`] ?? LARGOS[campo] ?? null;

/* ---------- RUT (módulo 11, igual que validar_rut y normalizar_rut en la base) ---------- */
export const rutLimpiar = v => String(v ?? '').replace(/[^0-9kK]/g, '').toUpperCase();
export function rutDv(cuerpo) {
  let suma = 0, m = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) { suma += Number(cuerpo[i]) * m; m = m === 7 ? 2 : m + 1; }
  const r = 11 - (suma % 11);
  return r === 11 ? '0' : r === 10 ? 'K' : String(r);
}
export function rutValido(v) {
  const s = rutLimpiar(v); if (s.length < 2) return false;
  const cuerpo = s.slice(0, -1), dv = s.slice(-1);
  return /^\d+$/.test(cuerpo) && Number(cuerpo) > 0 && rutDv(cuerpo) === dv;
}
// 12345678-5: así lo guarda la base
export function rutNormalizar(v) { const s = rutLimpiar(v); return s.length < 2 ? '' : s.slice(0, -1).replace(/^0+/, '') + '-' + s.slice(-1); }
// 12.345.678-5: así se muestra
export function rutMostrar(v) {
  const n = rutNormalizar(v); if (!n) return '';
  const [c, dv] = n.split('-'); return c.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + dv;
}

/* ---------- correo y teléfono (igual que validar_email, normalizar_telefono y validar_telefono en la base) ---------- */
export const emailNormalizar = v => String(v ?? '').trim().toLowerCase();
export function emailValido(v) {
  const e = emailNormalizar(v);
  return e.length >= 6 && e.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) && !e.includes('..') && !e.startsWith('.') && !e.includes('.@');
}
export function telefonoNormalizar(v) {
  const t = String(v ?? '').trim(), d = t.replace(/\D/g, '');
  if (!d) return '';
  if (/^56[2-9]\d{8}$/.test(d)) return '+' + d;
  if (/^[2-9]\d{8}$/.test(d)) return '+56' + d;
  return (t.startsWith('+') ? '+' : '') + d;
}
export const telefonoValido = v => /^\+?\d{8,15}$/.test(telefonoNormalizar(v));
export function telefonoMostrar(v) {
  const t = telefonoNormalizar(v), m = /^\+56(9)(\d{4})(\d{4})$/.exec(t);
  return m ? `+56 ${m[1]} ${m[2]} ${m[3]}` : t;
}

/* ---------- montos en pesos ---------- */
const NF = new Intl.NumberFormat('es-CL');
export const montoFormatear = n => (n === '' || n == null || Number.isNaN(Number(n))) ? '' : NF.format(Math.round(Number(n)));
// Lee lo que la persona escribió. En Chile el punto separa miles; un monto con decimales no se acepta (antes se leía «1.500,50» como 150.050).
export function montoLeer(v, { permiteCero = false } = {}) {
  const s = String(v ?? '').replace(/[\s$]/g, '');
  if (!s) return { ok: false, vacio: true, error: 'Escribe el monto.' };
  if (/[^\d.,]/.test(s)) return { ok: false, error: 'Escribe el monto solo con números, sin letras ni signos.' };
  if (/[.,]\d{1,2}$/.test(s) || s.endsWith(',')) return { ok: false, error: 'El monto va en pesos, sin decimales.' };
  const valor = Number(s.replace(/[.,]/g, ''));
  if (!Number.isSafeInteger(valor)) return { ok: false, error: 'Escribe el monto solo con números.' };
  if (valor === 0 && !permiteCero) return { ok: false, error: 'El monto debe ser mayor que cero.' };
  if (valor > MONTO_MAX) return { ok: false, error: 'El monto es demasiado grande. Revisa los ceros.' };
  return { ok: true, valor };
}

const UNI = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
  'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DEC = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CEN = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
// 0 a 999. Con apócope, «uno» pasa a «un» (veintiún mil, treinta y un pesos).
function tresCifras(n, apocope) {
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100), r = n % 100, partes = [];
  if (c) partes.push(CEN[c]);
  if (r) {
    let t;
    if (r < 30) t = UNI[r];
    else { const u = r % 10; t = DEC[Math.floor(r / 10)] + (u ? ' y ' + UNI[u] : ''); }
    if (apocope) t = t.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
    partes.push(t);
  }
  return partes.join(' ');
}
function menosDeUnMillon(n, apocope) {
  const miles = Math.floor(n / 1000), resto = n % 1000, partes = [];
  if (miles === 1) partes.push('mil'); else if (miles) partes.push(tresCifras(miles, true) + ' mil');
  if (resto) partes.push(tresCifras(resto, apocope));
  return partes.join(' ');
}
// 120000 -> «ciento veinte mil pesos». Sirve para que quien registra confirme el monto antes de guardar.
export function montoEnPalabras(n) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n) || n < 0 || n > MONTO_MAX) return '';
  if (n === 0) return 'cero pesos';
  const millones = Math.floor(n / 1e6), resto = n % 1e6, partes = [];
  if (millones === 1) partes.push('un millón'); else if (millones) partes.push(menosDeUnMillon(millones, true) + ' millones');
  if (resto) partes.push(menosDeUnMillon(resto, true));
  return partes.join(' ') + (n === 1 ? ' peso' : resto === 0 ? ' de pesos' : ' pesos');
}

/* ---------- exportación ---------- */
// S18: una celda de texto que empieza con = + - @ o tabulador no se ejecuta como fórmula al abrir el CSV en una planilla.
export const celdaCsv = (x, sep = ';') => { const t = String(x ?? '').split(sep).join(',').replace(/[\r\n]+/g, ' '); return /^[=+\-@\t]/.test(t) ? "'" + t : t; };

/* ---------- fechas ---------- */
export const fechaValida = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !Number.isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s;
const dmy = s => String(s).slice(0, 10).split('-').reverse().join('-');
export function fechaRevisar(s, { min = FECHA_MIN, max = FECHA_MAX, noFutura = null } = {}) {
  if (!s) return 'Elige la fecha.';
  if (!fechaValida(s)) return 'La fecha no es válida.';
  if (noFutura && s > noFutura) return 'La fecha no puede ser futura.';
  if (s < min) return `La fecha no puede ser anterior al ${dmy(min)}. Revisa el año.`;
  if (s > max) return `La fecha no puede ser posterior al ${dmy(max)}. Revisa el año.`;
  return '';
}

/* ---------- contraseñas ---------- */
const COMUNES = ['1234567890', '0123456789', '12345678910', 'qwertyuiop', 'contraseña', 'contrasena', 'password', 'tesoreria', 'iglesia123', 'aaaaaaaaaa', '1111111111', 'abcdefghij', 'jesucristo', 'bendiciones'];
export function claveRevisar(clave, { email = '', minimo = 10 } = {}) {
  const c = String(clave ?? '');
  if (c.length < minimo) return `Usa al menos ${minimo} caracteres (llevas ${c.length}).`;
  if (c.length > 72) return 'Usa como máximo 72 caracteres.';
  const b = c.toLowerCase();
  if (/^(.)\1+$/.test(c) || COMUNES.some(x => b.includes(x))) return 'Esa contraseña es muy fácil de adivinar. Usa una frase de varias palabras.';
  const usuario = String(email).split('@')[0].toLowerCase();
  if (usuario.length >= 4 && b.includes(usuario)) return 'No uses tu correo dentro de la contraseña.';
  return '';
}

/* ---------- mensajes de los campos de un formulario ---------- */
// Recibe un campo (o un objeto con las mismas propiedades) y devuelve el mensaje en español, o '' si está bien.
// Así el texto no depende del idioma en que esté el navegador.
export function mensajeDeCampo(el) {
  const v = el.validity; if (!v || v.valid) return '';
  const tipo = (el.type || '').toLowerCase(), tag = (el.tagName || '').toUpperCase();
  if (v.valueMissing) {
    if (tipo === 'checkbox') return 'Marca esta casilla para continuar.';
    if (tipo === 'radio') return 'Elige una de las opciones.';
    if (tipo === 'file') return 'Adjunta un archivo.';
    if (tag === 'SELECT') return 'Elige una opción.';
    if (tipo === 'date' || tipo === 'month') return 'Elige la fecha.';
    return 'Completa este campo.';
  }
  if (v.badInput) return tipo === 'date' || tipo === 'month' ? 'Escribe una fecha válida.' : 'Escribe solo números.';
  if (v.typeMismatch) return tipo === 'email' ? 'Escribe un correo válido, como nombre@dominio.cl.' : tipo === 'url' ? 'Escribe una dirección que empiece con https://.' : 'El formato no es válido.';
  if (v.tooShort) return `Debe tener al menos ${el.minLength} caracteres (llevas ${String(el.value ?? '').length}).`;
  if (v.tooLong) return `Puede tener como máximo ${el.maxLength} caracteres.`;
  if (v.rangeUnderflow) return tipo === 'date' ? `La fecha no puede ser anterior al ${dmy(el.min)}.` : tipo === 'month' ? 'Ese mes es anterior al permitido.' : `El valor mínimo es ${el.min}.`;
  if (v.rangeOverflow) return tipo === 'date' ? `La fecha no puede ser posterior al ${dmy(el.max)}.` : tipo === 'month' ? 'Ese mes es posterior al permitido.' : `El valor máximo es ${el.max}.`;
  if (v.patternMismatch) return el.title || 'El formato no es válido.';
  if (v.stepMismatch) return 'El valor no es válido.';
  return el.validationMessage && pareceEspanol(el.validationMessage) ? el.validationMessage : 'Revisa este campo.';
}

/* ---------- errores del servidor en español ---------- */
// Mensaje escrito por la propia app para la persona (por ejemplo «El archivo supera 10 MB.»): se muestra tal cual.
export class Aviso extends Error { constructor(m) { super(m); this.name = 'Aviso'; } }
export const esErrorDeRed = e => /Failed to fetch|NetworkError|Load failed|network request failed|ERR_INTERNET|ERR_NETWORK|fetch failed/i.test(e?.message || String(e ?? ''));
export function pareceEspanol(m) {
  const s = String(m || '');
  if (/[áéíóúñ¿¡]/i.test(s)) return true;
  const hallados = new Set((s.toLowerCase().match(/\b(el|la|los|las|del|que|para|con|una|ya|debe|falta|solo|este|esta|está|puede|tiene|hay)\b/g) || []));
  return hallados.size >= 2;
}
const CAMPO = { glosa: 'la glosa', nombre: 'el nombre', motivo: 'el motivo', nota: 'la nota', notas: 'las notas', texto: 'el texto', materia: 'la materia', numero: 'el número',
  observaciones: 'las observaciones', reunion: 'la reunión', descripcion: 'la descripción', documento: 'el documento', acreedor: 'el acreedor', cargo: 'el cargo',
  justificacion: 'la justificación', email: 'el correo', telefono: 'el teléfono', iglesia: 'el nombre de la iglesia', url_publica: 'la dirección pública', referencia: 'la referencia',
  folio_original: 'el folio original', emisor: 'el emisor', consentimiento_medio: 'el medio del consentimiento', nota_aprobacion: 'la nota', entrega_nota: 'la nota', conciliado_nota: 'la nota' };
function reglaCk(nombre) {
  const m = /^ck_(.+)_(largo|tope|rango)$/.exec(nombre || ''); if (!m) return null;
  const clave = Object.keys(LARGOS_BD).find(k => k.replace('.', '_') === m[1]);
  const col = clave ? clave.split('.')[1] : m[1].split('_').slice(1).join('_');
  if (m[2] === 'largo') return `Escribiste demasiado en ${CAMPO[col] || 'ese campo'}${clave ? ` (máximo ${LARGOS_BD[clave]} caracteres)` : ''}.`;
  if (m[2] === 'tope') return 'El monto es demasiado grande. Revisa los ceros.';
  return 'La fecha está fuera de rango. Revisa el año.';
}
const AUTH = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Tu correo aún no está confirmado. Pide al administrador que confirme tu usuario.',
  user_banned: 'Tu usuario está bloqueado. Habla con el administrador.',
  user_not_found: 'Correo o contraseña incorrectos.',
  weak_password: 'La contraseña es muy débil o aparece en filtraciones conocidas. Usa una frase larga que no uses en otro sitio.',
  same_password: 'La contraseña nueva debe ser distinta de la actual.',
  over_request_rate_limit: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
  over_email_send_rate_limit: 'Ya se envió un correo hace poco. Espera unos minutos antes de pedir otro.',
  email_exists: 'Ese correo ya tiene un usuario.', user_already_exists: 'Ese correo ya tiene un usuario.',
  signup_disabled: 'El registro de usuarios nuevos está desactivado. Pide tu usuario al administrador.',
  email_provider_disabled: 'El ingreso con correo está desactivado. Avisa al administrador.',
  email_address_invalid: 'Ese correo no es válido.', validation_failed: 'Hay un dato con formato incorrecto. Revisa lo que escribiste.',
  mfa_verification_failed: 'El código no es correcto. Escribe el que muestra ahora tu aplicación.',
  mfa_challenge_expired: 'El código venció. Escribe el que muestra ahora tu aplicación.',
  mfa_factor_name_conflict: 'Ya tienes un segundo factor en proceso. Vuelve a intentarlo.',
  too_many_enrolled_mfa_factors: 'Ya tienes el máximo de segundos factores. Pide al administrador que elimine uno.',
  insufficient_aal: 'Esta acción exige segundo factor. Actívalo en Mi cuenta y vuelve a entrar.',
  otp_expired: 'El enlace o el código venció. Pide uno nuevo.', flow_state_expired: 'El enlace venció. Pide uno nuevo.',
  reauthentication_needed: 'Por seguridad, vuelve a entrar antes de cambiar la contraseña.',
  session_expired: 'Tu sesión venció. Vuelve a entrar.', session_not_found: 'Tu sesión venció. Vuelve a entrar.',
  refresh_token_not_found: 'Tu sesión venció. Vuelve a entrar.', refresh_token_already_used: 'Tu sesión venció. Vuelve a entrar.', bad_jwt: 'Tu sesión venció. Vuelve a entrar.',
  captcha_failed: 'No se pudo verificar que eres una persona. Recarga la página e inténtalo de nuevo.',
  request_timeout: 'La operación tardó demasiado. Inténtalo de nuevo.', unexpected_failure: 'El servidor tuvo un problema. Inténtalo en un momento.'
};
const GENERICO = 'No se pudo completar la acción. Inténtalo de nuevo y, si se repite, avisa al administrador.';
// Convierte cualquier error (de la base, del ingreso, de los archivos o de la red) en un mensaje en español que diga qué hacer.
export function errorEnEspanol(e) {
  if (e == null) return GENERICO;
  const m = String(e.message ?? e), code = String(e.code ?? e.error_code ?? ''), status = Number(e.status ?? e.statusCode ?? 0);
  const todo = `${m} ${e.details ?? ''} ${e.hint ?? ''}`;
  if (e.name === 'Aviso') return m;
  if (esErrorDeRed(e)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'P0001') return m;                                    // regla de la tesorería: la base ya responde en español
  if (AUTH[code]) return AUTH[code];
  if (/^PGRST30[1-3]$/.test(code) || /JWT expired|invalid JWT|JWSError|Invalid Refresh Token|Refresh Token Not Found|session.*(expired|missing|not found)/i.test(m)) return AUTH.session_expired;
  if (/Invalid login credentials/i.test(m)) return AUTH.invalid_credentials;
  if (/Email not confirmed/i.test(m)) return AUTH.email_not_confirmed;
  if (/Password should be at least (\d+)/i.test(m)) return `La contraseña debe tener al menos ${/at least (\d+)/i.exec(m)[1]} caracteres.`;
  if (/password.*(pwned|leaked|compromised|weak|known to be)/i.test(m)) return AUTH.weak_password;
  if (/New password should be different/i.test(m)) return AUTH.same_password;
  if (/User already registered/i.test(m)) return AUTH.user_already_exists;
  if (/rate limit|too many requests/i.test(m) || status === 429) return AUTH.over_request_rate_limit;
  if (/Invalid TOTP code|invalid.*(otp|code)/i.test(m)) return AUTH.mfa_verification_failed;
  if (code === '23505' || /duplicate key value/i.test(m)) {
    if (/email/i.test(todo)) return 'Ese correo ya está registrado.';
    if (/rut/i.test(todo)) return 'Ese RUT ya está registrado.';
    if (/un_registro_por_culto/i.test(todo)) return 'Ya hay un conteo registrado para esa reunión en esa fecha.';
    if (/cliente_id/i.test(todo)) return 'Este registro ya se había enviado. Recarga para verlo.';
    if (/nombre/i.test(todo)) return 'Ya existe un registro con ese nombre.';
    if (/user_id/i.test(todo)) return 'Ese usuario ya está vinculado a otra persona.';
    return 'Ya existe un registro con esos datos.';
  }
  if (code === '23514' || /violates check constraint/i.test(m)) {
    const nombre = (/constraint "([^"]+)"/.exec(m) || [])[1] || '';
    return reglaCk(nombre) || (/rut/i.test(nombre) ? 'El RUT no es válido.' : /email/i.test(nombre) ? 'El correo no es válido.'
      : /monto|cuota|efectivo|transferencias|capital|contado/i.test(nombre) ? 'El monto no es válido. Debe ser un número mayor que cero.'
      : 'Hay un dato que no cumple las reglas de la tesorería. Revisa lo que escribiste.');
  }
  if (code === '23503') return 'El registro hace referencia a un dato que ya no está disponible. Recarga e inténtalo de nuevo.';
  if (code === '23502') return 'Falta un dato obligatorio.';
  if (['22P02', '22007', '22008', '22023'].includes(code)) return 'Hay un dato con formato incorrecto. Revisa las fechas y los números.';
  if (code === '22003') return 'El número es demasiado grande.';
  if (code === '22001') return 'Uno de los textos es demasiado largo.';
  if (code === '42501' || /row-level security|permission denied/i.test(m) || status === 403) return 'No tienes permiso para hacer esto.';
  if (code === '57014' || /statement timeout|canceling statement/i.test(m) || status === 408 || status === 504) return 'La operación tardó demasiado. Inténtalo de nuevo.';
  if (code === '40001' || code === '40P01') return 'Otra persona estaba cambiando lo mismo. Inténtalo de nuevo.';
  if (code === 'PGRST202' || code === '42883' || /Could not find the function/i.test(m)) return 'La app y la base de datos no están en la misma versión. Avisa al administrador.';
  if (code === 'PGRST116') return 'No se encontró el registro.';
  if (/already exists/i.test(m) && /resource|object|file/i.test(m)) return 'Ese archivo ya se había subido.';
  if (/mime type|not supported/i.test(m)) return 'Tipo de archivo no permitido. Solo fotos (JPG, PNG, WEBP) o PDF.';
  if (/too large|exceeded the maximum|payload/i.test(m) || status === 413) return 'El archivo supera el tamaño permitido (10 MB).';
  if (status === 401) return AUTH.session_expired;
  if (/^(08|53|57P)/.test(code) || status >= 500) return 'El servidor está ocupado o tuvo un problema. Inténtalo en un momento.';
  const esProgramacion = typeof TypeError !== 'undefined' && (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError || e instanceof SyntaxError);
  if (!esProgramacion && !code && pareceEspanol(m)) return m;       // mensaje escrito por la propia app
  return GENERICO;
}

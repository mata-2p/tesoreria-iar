// Pruebas de las validaciones de la app (web/validar.js). Correr: node --test tests/validar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as V from '../web/validar.js';

const esquema = fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');

test('RUT: dígito verificador, formatos y normalización', () => {
  for (const ok of ['11.111.111-1', '12345678-5', '12.345.678-5', '76.086.428-5', '5.126.663-3', '20000003-K', '20.000.003-k', '0012345678-5']) assert.equal(V.rutValido(ok), true, ok);
  for (const mal of ['', '1', '12.345.678-9', '11111111-2', 'abcdefgh-1', '12345678', '-5', '0-0']) assert.equal(V.rutValido(mal), false, mal);
  assert.equal(V.rutNormalizar(' 12.345.678-5 '), '12345678-5');
  assert.equal(V.rutNormalizar('0012345678-5'), '12345678-5');
  assert.equal(V.rutNormalizar('20.000.003-k'), '20000003-K');
  assert.equal(V.rutMostrar('123456785'), '12.345.678-5');
  assert.equal(V.rutMostrar(''), '');
});

test('Correo: mismas reglas que validar_email() en la base', () => {
  for (const ok of ['nombre.apellido@iglesia.cl', 'a.b+c@sub.dominio.org', '  Maria.Jose@Ejemplo.CL ']) assert.equal(V.emailValido(ok), true, ok);
  for (const mal of ['sin-arroba.cl', 'a@b', 'a b@c.cl', 'a..b@c.cl', '.a@c.cl', 'a.@c.cl', 'a@c..cl', 'a@@c.cl', 'ñandú@c.cl', '']) assert.equal(V.emailValido(mal), false, mal);
  assert.equal(V.emailNormalizar('  Maria.Jose@Ejemplo.CL '), 'maria.jose@ejemplo.cl');
});

test('Teléfono: un solo formato, igual que normalizar_telefono() en la base', () => {
  const casos = { '9 1234 5678': '+56912345678', '+56 9 1234 5678': '+56912345678', '56912345678': '+56912345678', '(72) 223 4567': '+56722234567', '+1 415 555 0100': '+14155550100', '  ': '' };
  for (const [e, s] of Object.entries(casos)) assert.equal(V.telefonoNormalizar(e), s, e);
  assert.equal(V.telefonoValido('9 1234 5678'), true);
  assert.equal(V.telefonoValido('12345'), false);
  assert.equal(V.telefonoValido('abc'), false);
  assert.equal(V.telefonoMostrar('912345678'), '+56 9 1234 5678');
});

test('Montos: se leen en pesos, sin decimales y con tope', () => {
  assert.deepEqual(V.montoLeer('120.000'), { ok: true, valor: 120000 });
  assert.deepEqual(V.montoLeer('$ 1.250.000'), { ok: true, valor: 1250000 });
  assert.deepEqual(V.montoLeer('85800'), { ok: true, valor: 85800 });
  assert.equal(V.montoLeer('').vacio, true);
  assert.equal(V.montoLeer('1.500,50').ok, false);            // antes se leía como 150.050
  assert.equal(V.montoLeer('1500.5').ok, false);
  assert.equal(V.montoLeer('12a').ok, false);
  assert.equal(V.montoLeer('-500').ok, false);
  assert.equal(V.montoLeer('0').ok, false);
  assert.deepEqual(V.montoLeer('0', { permiteCero: true }), { ok: true, valor: 0 });
  assert.equal(V.montoLeer('100.000.000.000').ok, false);
  assert.equal(V.montoLeer('99.999.999.999').ok, true);
  assert.equal(V.montoFormatear(1250000), '1.250.000');
  assert.equal(V.montoFormatear(''), '');
});

test('Montos en palabras', () => {
  const casos = { 0: 'cero pesos', 1: 'un peso', 2: 'dos pesos', 15: 'quince pesos', 16: 'dieciséis pesos', 21: 'veintiún pesos', 22: 'veintidós pesos', 31: 'treinta y un pesos',
    100: 'cien pesos', 101: 'ciento un pesos', 500: 'quinientos pesos', 999: 'novecientos noventa y nueve pesos', 1000: 'mil pesos', 1001: 'mil un pesos', 2000: 'dos mil pesos',
    21000: 'veintiún mil pesos', 84800: 'ochenta y cuatro mil ochocientos pesos', 100000: 'cien mil pesos', 120000: 'ciento veinte mil pesos', 300000: 'trescientos mil pesos',
    1000000: 'un millón de pesos', 1000001: 'un millón un pesos', 2504316: 'dos millones quinientos cuatro mil trescientos dieciséis pesos', 21000000: 'veintiún millones de pesos',
    52152239: 'cincuenta y dos millones ciento cincuenta y dos mil doscientos treinta y nueve pesos', 1000000000: 'mil millones de pesos', 2500000000: 'dos mil quinientos millones de pesos' };
  for (const [n, t] of Object.entries(casos)) assert.equal(V.montoEnPalabras(Number(n)), t, n);
  assert.equal(V.montoEnPalabras(-1), '');
  assert.equal(V.montoEnPalabras(V.MONTO_MAX + 1), '');
});

test('Fechas: válidas, en rango y no futuras', () => {
  assert.equal(V.fechaValida('2026-12-14'), true);
  assert.equal(V.fechaValida('2026-02-30'), false);
  assert.equal(V.fechaValida('14-12-2026'), false);
  assert.equal(V.fechaRevisar('2026-12-14'), '');
  assert.match(V.fechaRevisar('0206-12-14'), /Revisa el año/);
  assert.match(V.fechaRevisar('2206-12-14'), /Revisa el año/);
  assert.match(V.fechaRevisar('2026-12-15', { noFutura: '2026-12-14' }), /futura/);
  assert.match(V.fechaRevisar(''), /Elige/);
});

test('Contraseñas: largo, comunes y correo', () => {
  assert.match(V.claveRevisar('corta'), /al menos 10/);
  assert.match(V.claveRevisar('1234567890'), /fácil de adivinar/);
  assert.match(V.claveRevisar('aaaaaaaaaaaa'), /fácil de adivinar/);
  assert.match(V.claveRevisar('matias.barria-2026', { email: 'matias.barria@ejemplo.cl' }), /correo/);
  assert.equal(V.claveRevisar('caballo-rojo-ventana-71', { email: 'matias@ejemplo.cl' }), '');
});

test('Mensajes de campo en español, sin depender del idioma del navegador', () => {
  const campo = (extra, validity) => ({ type: 'text', tagName: 'INPUT', value: '', validity: { valid: false, ...validity }, ...extra });
  assert.equal(V.mensajeDeCampo({ validity: { valid: true } }), '');
  assert.equal(V.mensajeDeCampo(campo({}, { valueMissing: true })), 'Completa este campo.');
  assert.equal(V.mensajeDeCampo(campo({ tagName: 'SELECT' }, { valueMissing: true })), 'Elige una opción.');
  assert.equal(V.mensajeDeCampo(campo({ type: 'checkbox' }, { valueMissing: true })), 'Marca esta casilla para continuar.');
  assert.match(V.mensajeDeCampo(campo({ type: 'email' }, { typeMismatch: true })), /correo válido/);
  assert.equal(V.mensajeDeCampo(campo({ minLength: 10, value: 'abc' }, { tooShort: true })), 'Debe tener al menos 10 caracteres (llevas 3).');
  assert.equal(V.mensajeDeCampo(campo({ type: 'date', max: '2026-12-14' }, { rangeOverflow: true })), 'La fecha no puede ser posterior al 14-12-2026.');
  assert.equal(V.mensajeDeCampo(campo({ title: 'Seis dígitos.' }, { patternMismatch: true })), 'Seis dígitos.');
});

test('Errores del servidor: siempre en español y con qué hacer', () => {
  const E = V.errorEnEspanol;
  assert.equal(E({ code: 'P0001', message: 'El mes 11-2026 está cerrado.' }), 'El mes 11-2026 está cerrado.');
  assert.equal(E({ code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 }), 'Correo o contraseña incorrectos.');
  assert.equal(E({ message: 'Invalid login credentials' }), 'Correo o contraseña incorrectos.');
  assert.match(E({ message: 'JWT expired', code: 'PGRST301' }), /sesión venció/);
  assert.match(E(new TypeError('Failed to fetch')), /Sin conexión/);
  assert.equal(E({ code: '23505', message: 'duplicate key value violates unique constraint "personas_email_key"', details: 'Key (email)=(a@b.cl) already exists.' }), 'Ese correo ya está registrado.');
  assert.equal(E({ code: '23505', message: 'duplicate key value violates unique constraint "conteos_un_registro_por_culto"' }), 'Ya hay un conteo registrado para esa reunión en esa fecha.');
  assert.equal(E({ code: '23514', message: 'new row for relation "movimientos" violates check constraint "ck_movimientos_glosa_largo"' }), 'Escribiste demasiado en la glosa (máximo 300 caracteres).');
  assert.equal(E({ code: '23514', message: 'new row for relation "observacion_respuestas" violates check constraint "ck_observacion_respuestas_texto_largo"' }), 'Escribiste demasiado en el texto (máximo 2000 caracteres).');
  assert.equal(E({ code: '23514', message: 'new row for relation "movimientos" violates check constraint "ck_movimientos_monto_tope"' }), 'El monto es demasiado grande. Revisa los ceros.');
  assert.match(E({ code: '23514', message: 'violates check constraint "ck_recibos_fecha_rango"' }), /Revisa el año/);
  assert.match(E({ code: '42501', message: 'permission denied for function _actor' }), /No tienes permiso/);
  assert.match(E({ code: '57014', message: 'canceling statement due to statement timeout' }), /tardó demasiado/);
  assert.match(E({ code: 'PGRST202', message: 'Could not find the function public.version_esquema without parameters in the schema cache' }), /misma versión/);
  assert.match(E({ message: 'Password should be at least 10 characters.', status: 422 }), /al menos 10 caracteres/);
  assert.match(E({ code: 'over_request_rate_limit', status: 429, message: 'Request rate limit reached' }), /Demasiados intentos/);
  assert.equal(E(new V.Aviso('Solo fotos (JPG, PNG, WEBP) o PDF.')), 'Solo fotos (JPG, PNG, WEBP) o PDF.');
  assert.equal(E(new Error('El archivo está vacío.')), 'El archivo está vacío.');
  assert.match(E(new TypeError("Cannot read properties of undefined (reading 'id')")), /No se pudo completar/);
  assert.match(E({ message: 'Something unexpected in English' }), /No se pudo completar/);
  assert.match(E({ status: 503, message: 'Service Unavailable' }), /servidor/);
  for (const m of [E({ message: 'weird' }), E(null), E({ code: '23503', message: 'insert or update on table violates foreign key constraint' })]) assert.equal(V.pareceEspanol(m), true, m);
});

test('Exportación CSV: una celda no se ejecuta como fórmula', () => {
  assert.equal(V.celdaCsv('=HYPERLINK("http://x")'), `'=HYPERLINK("http://x")`);
  assert.equal(V.celdaCsv('+56912345678'), "'+56912345678");
  assert.equal(V.celdaCsv('-5'), "'-5");
  assert.equal(V.celdaCsv('@cmd'), "'@cmd");
  assert.equal(V.celdaCsv('Boleta 123; anexo\nlínea 2'), 'Boleta 123, anexo línea 2');
  assert.equal(V.celdaCsv(null), '');
  assert.equal(V.celdaCsv(1500), '1500');
});

test('Los límites de la app son los mismos que aplica la base', () => {
  const filas = [...esquema.matchAll(/\('([a-z_]+)','([a-z_]+)','(largo|tope|rango)','(\d*)'\)/g)].map(m => ({ tabla: m[1], col: m[2], regla: m[3], valor: m[4] }));
  const largos = Object.fromEntries(filas.filter(f => f.regla === 'largo').map(f => [`${f.tabla}.${f.col}`, Number(f.valor)]));
  assert.ok(Object.keys(largos).length >= 39, 'se leyeron los largos del esquema');
  assert.deepEqual(V.LARGOS_BD, largos);
  for (const f of filas.filter(f => f.regla === 'tope')) assert.equal(Number(f.valor), V.MONTO_MAX, `${f.tabla}.${f.col}`);
  assert.ok(esquema.includes(`between date ''${V.FECHA_MIN}'' and date ''${V.FECHA_MAX}''`), 'rango de fechas');
  // los largos de los formularios no superan los de la tabla donde se guardan
  const destino = { glosa: 'movimientos.glosa', motivo: 'anulaciones.motivo', materia: 'acuerdos.materia', numero: 'acuerdos.numero', nombre: 'personas.nombre', cargo: 'personas.cargo',
    email: 'personas.email', telefono: 'personas.telefono', iglesia: 'config.iglesia', url: 'config.url_publica', acreedor: 'obligaciones.acreedor', documento: 'obligaciones.documento',
    reunion: 'conteos.reunion', texto: 'observaciones.texto', 'fondo:nombre': 'fondos.nombre', 'categoria:nombre': 'categorias.nombre', 'custodia:nombre': 'custodias.nombre', 'oblig:notas': 'obligaciones.notas' };
  for (const [campo, col] of Object.entries(destino)) assert.ok(V.LARGOS[campo] <= largos[col], `${campo} (${V.LARGOS[campo]}) cabe en ${col} (${largos[col]})`);
});

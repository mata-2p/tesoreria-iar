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
  assert.match(V.claveRevisar('camila.rojas-2026', { email: 'camila.rojas@ejemplo.cl' }), /correo/);
  assert.equal(V.claveRevisar('caballo-rojo-ventana-71', { email: 'camila@ejemplo.cl' }), '');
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
  assert.equal(V.mensajeDeCampo(campo({ type: 'date', validationMessage: 'Escribe la fecha como día-mes-año, por ejemplo 15-12-2026.' }, { valueMissing: true, customError: true })),
    'Escribe la fecha como día-mes-año, por ejemplo 15-12-2026.', 'una fecha mal escrita dice cómo escribirla, no solo que falta');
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

test('Nombres: se aceptan las variantes reales y se dice cómo escribirlos', () => {
  for (const ok of ['Li', 'María-José', "O'Higgins", 'D’Angelo', 'Juan de Dios', 'Ñuñez', 'José  Luis ', 'M. Antonia', 'Søren']) assert.equal(V.nombreRevisar(ok), '', ok);
  assert.match(V.nombreRevisar(''), /^Escribe los nombres\.$/);
  assert.equal(V.nombreRevisar('', { obligatorio: false }), '');
  assert.match(V.nombreRevisar('Juan 2'), /solo con letras/);
  assert.match(V.nombreRevisar('juan@correo'), /solo con letras/);
  assert.match(V.nombreRevisar('A'), /al menos 2 letras/);
  assert.match(V.nombreRevisar('a'.repeat(61)), /máximo 60/);
  assert.match(V.nombreRevisar('b'.repeat(41), { que: 'el apellido paterno', max: V.APELLIDO_MAX }), /máximo 40/);
  // ningún mensaje culpa a la persona ni dice que su nombre «está mal»
  for (const m of [V.nombreRevisar('Juan 2'), V.nombreRevisar('A'), V.nombreRevisar('')]) assert.doesNotMatch(m, /inválid|incorrect|mal /i);
});

test('Nombres: mayúsculas, unión, separación propuesta y formas de mostrar', () => {
  const casos = { 'JUAN PÉREZ': 'Juan Pérez', 'maría  josé': 'María José', "o'higgins": "O'Higgins", 'juan de dios': 'Juan de Dios', 'de la fuente': 'De la Fuente',
    'ana-maría': 'Ana-María', 'McDonald': 'McDonald', 'DeSantis': 'DeSantis', 'ÁNGELA ÑANCO': 'Ángela Ñanco', '': '' };
  for (const [e, s] of Object.entries(casos)) assert.equal(V.nombrePropio(e), s, e);
  assert.equal(V.nombreUnir(' María  José ', "O'Higgins", ''), "María José O'Higgins");
  assert.equal(V.nombreUnir('Li', 'Wu', 'Chen'), 'Li Wu Chen');
  assert.deepEqual(V.nombreSeparar('Juan Pérez'), { nombres: 'Juan', paterno: 'Pérez', materno: '' });
  assert.deepEqual(V.nombreSeparar('Juan Pérez Soto'), { nombres: 'Juan', paterno: 'Pérez', materno: 'Soto' });
  assert.deepEqual(V.nombreSeparar('María José Pérez Soto'), { nombres: 'María José', paterno: 'Pérez', materno: 'Soto' });
  assert.deepEqual(V.nombreSeparar('María José de la Fuente Soto'), { nombres: 'María José', paterno: 'de la Fuente', materno: 'Soto' });
  assert.deepEqual(V.nombreSeparar('Juan de Dios Pérez San Martín'), { nombres: 'Juan de Dios', paterno: 'Pérez', materno: 'San Martín' });
  assert.deepEqual(V.nombreSeparar('Cher'), { nombres: 'Cher', paterno: '', materno: '' });
  // separar y volver a unir no pierde ni cambia nada: es lo que exige la regla ck_personas_partes de la base
  for (const n of ['María José de la Fuente Soto', 'Juan Pérez', 'Ana del Río', 'Luis Alberto Soto y Rey Díaz']) {
    const s = V.nombreSeparar(n); assert.equal(V.nombreUnir(s.nombres, s.paterno, s.materno), n, n);
  }
  const nueva = { nombre: 'Matías Jair Barría Hernández', nombres: 'Matías Jair', apellido_paterno: 'Barría', apellido_materno: 'Hernández' }, antigua = { nombre: 'Revisora Ejemplo' };
  assert.equal(V.nombrePila(nueva), 'Matías'); assert.equal(V.nombrePila(antigua), 'Revisora'); assert.equal(V.nombrePila(null), '');
  assert.equal(V.nombreCorto(nueva), 'Matías Barría'); assert.equal(V.nombreCorto(antigua), 'Revisora Ejemplo');
  assert.equal(V.nombreOrden(nueva), 'Barría Hernández, Matías Jair'); assert.equal(V.nombreOrden(antigua), 'Revisora Ejemplo');
  assert.equal(V.nombreOrden({ nombre: 'Li Wu', nombres: 'Li', apellido_paterno: 'Wu', apellido_materno: null }), 'Wu, Li');
  assert.equal(V.sinTildes('María ÑANCO Güemes'), 'maria nanco guemes');
});

test('Correo: completa el dominio con un toque', () => {
  assert.deepEqual(V.emailCompletar('juan.perez'), ['juan.perez@gmail.com', 'juan.perez@hotmail.com', 'juan.perez@outlook.com', 'juan.perez@yahoo.com', 'juan.perez@icloud.com']);
  assert.deepEqual(V.emailCompletar('juan@'), V.emailCompletar('juan'));
  assert.deepEqual(V.emailCompletar('Juan@HO'), ['juan@hotmail.com', 'juan@hotmail.cl', 'juan@hotmail.es', 'juan@hotmail.com.ar', 'juan@hotmail.co.uk']);
  assert.deepEqual(V.emailCompletar('juan@l', 2), ['juan@live.com', 'juan@live.cl']);
  assert.deepEqual(V.emailCompletar('juan@gmail.com'), []);      // ya está completo
  assert.deepEqual(V.emailCompletar('juan@iglesia.c'), []);      // dominio propio: no hay nada que proponer
  assert.deepEqual(V.emailCompletar(''), []);
  assert.deepEqual(V.emailCompletar('@gmail'), []);
  assert.deepEqual(V.emailCompletar('juan pérez'), []);
  for (const c of V.emailCompletar('ana')) assert.equal(V.emailValido(c), true, c);
});

test('Correo: detecta el error de tipeo en el dominio y propone la corrección', () => {
  const casos = { 'ana@gmial.com': 'ana@gmail.com', 'ana@gmai.com': 'ana@gmail.com', 'ana@gamil.com': 'ana@gmail.com', 'ana@gmail.con': 'ana@gmail.com', 'ana@gmail.co': 'ana@gmail.com',
    'ana@gmail,com': 'ana@gmail.com', 'ana@gmail.cl': 'ana@gmail.com', 'ana@gmaill.com': 'ana@gmail.com', 'Ana@GMAIL.COM ': '', 'ana@hotmial.com': 'ana@hotmail.com',
    'ana@hotmail.con': 'ana@hotmail.com', 'ana@hotmai.com': 'ana@hotmail.com', 'ana@hormail.com': 'ana@hotmail.com', 'ana@outlok.com': 'ana@outlook.com',
    'ana@outlook.cmo': 'ana@outlook.com', 'ana@yaho.com': 'ana@yahoo.com', 'ana@yahooo.es': 'ana@yahoo.es', 'ana@iclod.com': 'ana@icloud.com', 'ana@live.c': 'ana@live.cl',
    'ana@empresa.con': 'ana@empresa.com', 'ana@gmail..com': 'ana@gmail.com' };
  for (const [e, s] of Object.entries(casos)) assert.equal(V.emailSugerir(e), s, e);
  // dominios que existen o que son propios de una organización: no se propone nada
  for (const ok of ['ana@gmail.com', 'ana@hotmail.cl', 'ana@outlook.cl', 'ana@live.cl', 'ana@ymail.com', 'ana@mail.com', 'ana@email.com', 'ana@gmx.com', 'ana@me.com',
    'ana@yahoo.com.ar', 'ana@iglesia.cl', 'ana@ug.uchile.cl', 'ana@municipalidad.cl', 'ana@empresa.com', 'ana@constructora.cl', 'ana', 'ana@', '@gmail.com', ''])
    assert.equal(V.emailSugerir(ok), '', ok);
  // toda propuesta es un correo válido
  for (const e of Object.keys(casos)) { const s = V.emailSugerir(e); if (s) assert.equal(V.emailValido(s), true, s); }
});

test('Teléfono: país más número, con tolerancia a cómo lo escribe la gente', () => {
  assert.equal(V.PAISES[0].id, 'CL');
  assert.equal(new Set(V.PAISES.map(p => p.id)).size, V.PAISES.length);
  for (const p of V.PAISES) { assert.equal(V.telefonoRevisar(p.id, p.ejemplo), '', p.nombre); assert.match(V.telefonoUnir(p.id, p.ejemplo), new RegExp('^\\+' + p.codigo + '\\d{' + p.min + ',' + p.max + '}$'), p.nombre); }
  const unir = { 'CL|9 1234 5678': '+56912345678', 'CL|+56 9 1234 5678': '+56912345678', 'CL|56912345678': '+56912345678', 'CL|09 1234 5678': '+56912345678', 'CL|(72) 223 4567': '+56722234567',
    'CL|0056 9 1234 5678': '+56912345678', 'AR|011 2345 6789': '+541123456789', 'AR|+54 9 11 2345 6789': '+5491123456789', 'PE|987654321': '+51987654321',
    'US|(415) 555-0100': '+14155550100', '|+44 20 7946 0958': '+442079460958', 'CL|': '', 'CL|+54 9 11 2345 6789': '+5491123456789' };
  for (const [e, s] of Object.entries(unir)) { const [p, n] = e.split('|'); assert.equal(V.telefonoUnir(p, n), s, e); }
  assert.deepEqual(V.telefonoSeparar('+56912345678'), { pais: 'CL', numero: '912345678' });
  assert.deepEqual(V.telefonoSeparar('912345678'), { pais: 'CL', numero: '912345678' });
  assert.deepEqual(V.telefonoSeparar('+5491123456789'), { pais: 'AR', numero: '91123456789' });
  assert.deepEqual(V.telefonoSeparar('+59171234567'), { pais: 'BO', numero: '71234567' });
  assert.deepEqual(V.telefonoSeparar('+14155550100'), { pais: 'US', numero: '4155550100' });
  assert.deepEqual(V.telefonoSeparar('+18095550100'), { pais: 'DO', numero: '8095550100' });
  assert.deepEqual(V.telefonoSeparar('+442079460958'), { pais: '', numero: '+442079460958' });
  assert.deepEqual(V.telefonoSeparar(''), { pais: 'CL', numero: '' });
  // separar y unir devuelve el mismo número
  for (const t of ['+56912345678', '+56722234567', '+5491123456789', '+14155550100', '+18095550100', '+442079460958', '+59899123456']) { const s = V.telefonoSeparar(t); assert.equal(V.telefonoUnir(s.pais, s.numero), t, t); }
  assert.equal(V.telefonoRevisar('CL', ''), '');
  assert.match(V.telefonoRevisar('CL', '9 1234 567'), /tiene 9 dígitos y escribiste 8/);
  assert.match(V.telefonoRevisar('CL', '1 1234 5678'), /empieza con 9/);
  assert.match(V.telefonoRevisar('CL', '9 1234 abcd'), /solo con números/);
  assert.match(V.telefonoRevisar('AR', '1234'), /de 10 a 11 dígitos y escribiste 4/);
  assert.match(V.telefonoRevisar('', '12345'), /código de país/);
  assert.equal(V.telefonoRevisar('', '+44 20 7946 0958'), '');
  assert.equal(V.telefonoRevisar('CL', '+54 9 11 2345 6789'), '');   // pegó un número de otro país: vale, y el país se corrige solo
  for (const m of [V.telefonoRevisar('CL', '123'), V.telefonoRevisar('CL', '1 1234 5678')]) assert.doesNotMatch(m, /inválid|incorrect/i);
});

test('Teléfono: se muestra en bloques legibles', () => {
  const casos = { '+56912345678': '+56 9 1234 5678', '912345678': '+56 9 1234 5678', '+56222345678': '+56 2 2234 5678', '+56722234567': '+56 72 223 4567',
    '+5491123456789': '+54 9 11 2345 6789', '+14155550100': '+1 415 555 0100', '+51987654321': '+51 987 654 321', '+442079460958': '+442079460958', '': '' };
  for (const [e, s] of Object.entries(casos)) assert.equal(V.telefonoMostrar(e), s, e);
  assert.equal(V.telefonoMostrar('+56912345678', { nacional: true }), '9 1234 5678');
  assert.equal(V.telefonoMostrar('+5491123456789', { nacional: true }), '9 11 2345 6789');
});

test('Errores de la base sobre nombres y metas llegan en español', () => {
  const ck = n => V.errorEnEspanol({ code: '23514', message: `new row for relation "x" violates check constraint "${n}"` });
  assert.match(ck('ck_personas_nombres_largo'), /demasiado en los nombres \(máximo 60/);
  assert.match(ck('ck_personas_apellido_paterno_largo'), /el apellido paterno \(máximo 40/);
  assert.match(ck('ck_personas_partes'), /nombres y apellidos/);
  assert.match(ck('ck_metas_forma'), /meta/);
  assert.match(ck('ck_metas_monto_tope'), /demasiado grande/);
  assert.match(V.errorEnEspanol({ code: '23505', message: 'duplicate key value violates unique constraint "uq_metas_obligacion_activa"' }), /ya tiene una meta activa/);
});

test('si Supabase pide volver a entrar para cambiar la contraseña, la app lo dice en español', () => {
  assert.match(V.errorEnEspanol({ code: 'reauthentication_needed', message: 'Password update requires reauthentication' }), /cierra la sesión, vuelve a entrar/);
  assert.match(V.errorEnEspanol({ message: 'Password update requires reauthentication' }), /cierra la sesión, vuelve a entrar/);
});

// Lectura de la cartola y sugerencias (web/cartola.js). Los archivos tienen la forma de los reales; ningún nombre, número ni monto es de una persona real.
import test from 'node:test'; import assert from 'node:assert/strict';
import { lineasCartola, esMercadoPago, parseMonto, parseFecha, quienDice, calzaNombre, quienPuedeSer, paraQueEs, mesPorPagar, terminaEnTemplo } from '../web/cartola.js';

const RES = ['INITIAL_BALANCE', 'CREDITS', 'DEBITS', 'FEES', 'TAX_WITHHOLDINGS', 'AVERAGE_DAILY_BALANCE', 'FINAL_BALANCE'];
const COL = ['RELEASE_DATE', 'MOVEMENT_TYPE', 'TRANSACTION_TYPE', 'TRANSACTION_ID', 'CURRENCY_DESCRIPTION', 'TRANSACTION_NET_AMOUNT', 'MP_PROCESSING_FEE', 'STORE_NAME'];
const mp = (inicial, final, filas) => [RES, [inicial, '0,00', '0,00', '0,00', '0,00', '0,00', final], [''], COL, ...filas];
const abono = (fecha, id, monto, quien, comision = '0,00') => [fecha, 'Abono', 'Transferencia recibida', id, 'CLP', monto, comision, quien];

test('estado de cuenta de Mercado Pago: fecha, monto, quién transfirió y número de operación', () => {
  const rows = mp('0,00', '40.001,00', [abono('05-01-2027 09:49:40', '900000000001', '30.001,00', 'SOTO ROJAS ANA MARIA'), abono('06-01-2027 23:59:59', '900000000002', '10.000,00', 'PEREZ DIAZ JUAN')]);
  assert.equal(esMercadoPago(rows), true);
  assert.deepEqual(lineasCartola(rows), [
    { fecha: '2027-01-05', monto: 30001, descripcion: 'Transferencia recibida · SOTO ROJAS ANA MARIA', documento: '900000000001', saldo: null, n: 1 },
    { fecha: '2027-01-06', monto: 10000, descripcion: 'Transferencia recibida · PEREZ DIAZ JUAN', documento: '900000000002', saldo: null, n: 1 }]);
});
test('Mercado Pago: lo que sale va negativo, venga o no con el signo', () => {
  for (const m of ['300.000,00', '-300.000,00']) {
    const l = lineasCartola(mp('500.000,00', '200.000,00', [['02-01-2027 10:00:00', 'Cargo', 'Transferencia enviada', '900000000003', 'CLP', m, '0,00', 'IGLESIA EJEMPLO']]));
    assert.equal(l.length, 1); assert.equal(l[0].monto, -300000);
  }
});
test('Mercado Pago con comisión: el pago completo por un lado y la comisión por otro', () => {
  const l = lineasCartola(mp('0,00', '29.702,00', [abono('03-01-2027 12:00:00', '900000000004', '29.702,00', 'SOTO ROJAS ANA', '299,00')]));
  assert.deepEqual(l.map(x => [x.monto, x.descripcion]), [[30001, 'Transferencia recibida · SOTO ROJAS ANA'], [-299, 'Comisión de Mercado Pago']]);
  assert.equal(l.reduce((a, x) => a + x.monto, 0), 29702, 'la suma sigue siendo lo que entró a la cuenta');
});
test('Mercado Pago: si no cuadra con su propio resumen, o viene en otra moneda, no se importa nada', () => {
  assert.throws(() => lineasCartola(mp('0,00', '50.000,00', [abono('05-01-2027', '900000000001', '30.001,00', 'SOTO ROJAS ANA')])), /no cuadra/);
  const usd = abono('05-01-2027', '900000000001', '30,00', 'SOTO ROJAS ANA'); usd[4] = 'USD';
  assert.throws(() => lineasCartola(mp('0,00', '30,00', [usd])), /otra moneda/);
  assert.deepEqual(lineasCartola(mp('0,00', '0,00', [])), [], 'un período sin movimientos no es un error de cuadre');
});
test('la cartola de un banco se sigue leyendo igual', () => {
  const l = lineasCartola([['Banco Ejemplo'], ['Fecha', 'Descripción', 'N° documento', 'Cargo', 'Abono', 'Saldo'], ['05/01/2027', 'TRANSFERENCIA DE JUAN PEREZ', '11', '', '20.000', '120.000'], ['05/01/2027', 'COMISION', '12', '2.990', '', '117.010'], ['05/01/2027', 'COMISION', '12', '2.990', '', '114.020']]);
  assert.deepEqual(l.map(x => [x.fecha, x.monto, x.documento, x.saldo, x.n]), [['2027-01-05', 20000, '11', 120000, 1], ['2027-01-05', -2990, '12', 117010, 1], ['2027-01-05', -2990, '12', 114020, 2]]);
  assert.deepEqual(lineasCartola([]), []);
  assert.equal(parseMonto('1.813.600,00'), 1813600); assert.equal(parseMonto('(2.990)'), -2990); assert.equal(parseMonto('$ 5.000-'), -5000); assert.equal(parseMonto(''), 0);
  assert.equal(parseFecha('5-1-27'), '2027-01-05'); assert.equal(parseFecha('2027-01-05T10:00'), '2027-01-05'); assert.equal(parseFecha('nada'), null);
});

const P = (id, nombres, apellido_paterno, apellido_materno, o = {}) => ({ id, nombres, apellido_paterno, apellido_materno, nombre: [nombres, apellido_paterno, apellido_materno].filter(Boolean).join(' '), tipo: 'persona', activo: true, ...o });
const ana = P('ana', 'Ana María', 'Soto', 'Rojas'), anaP = P('anap', 'Ana', 'Soto', 'Pérez'), hijo = P('hijo', 'José', 'Muñoz', 'Díaz'), papa = P('papa', 'José', 'Muñoz', 'Lagos');
const GENTE = [ana, anaP, hijo, papa, P('ent', 'Soto', 'Rojas', '', { nombre: 'Ana Soto Rojas Ltda.', tipo: 'entidad' }), P('fue', 'Ana', 'Soto', 'Rojas', { activo: false }), { id: 'vieja', nombre: 'Rosa de los Ángeles Vera Tapia', tipo: 'persona', activo: true }];
const T = q => 'Transferencia recibida · ' + q, quien = (q, antes) => quienPuedeSer(T(q), GENTE, antes).map(x => [x.persona.id, x.como]);

test('reconoce a la persona con apellidos primero, sin tildes y con o sin segundo nombre', () => {
  assert.equal(quienDice(T('SOTO ROJAS ANA')), 'SOTO ROJAS ANA'); assert.equal(quienDice('ABONO DE TERCEROS'), 'ABONO DE TERCEROS');
  assert.deepEqual(quien('SOTO ROJAS ANA MARIA'), [['ana', 'completo']]);
  assert.deepEqual(quien('SOTO ROJAS ANA'), [['ana', 'completo']]);
  assert.deepEqual(quien('MUNOZ LAGOS JOSE'), [['papa', 'completo']], 'ñ y tildes; padre e hijo no se confunden');
  assert.deepEqual(quien('VERA TAPIA ROSA DE LOS ANGELES'), [['vieja', 'completo']], 'una ficha antigua, con el nombre en una sola casilla');
});
test('un nombre parecido se dice que es parecido, y dos iguales se muestran los dos', () => {
  assert.deepEqual(quien('SOTO ROJAS ROSA'), [], 'dos apellidos iguales y otro nombre no es la persona');
  assert.deepEqual(quien('MUNOZ JOSE').map(x => x[1]), ['parecido', 'parecido']);
  assert.deepEqual(quien('MUNOZ JOSE').map(x => x[0]).sort(), ['hijo', 'papa']);
  assert.deepEqual(quien('SOTO SILVA ANA'), [['ana', 'parecido'], ['anap', 'parecido']]);
  assert.deepEqual(quien('GONZALEZ PEDRO'), []); assert.deepEqual(quien(''), []); assert.deepEqual(quienPuedeSer('COMISION', GENTE), []);
});
test('quien ya transfirió por otra persona se recuerda', () => {
  const antes = n => n === 'GONZALEZ PEDRO' ? ['ana', 'noexiste'] : [];
  assert.deepEqual(quien('GONZALEZ PEDRO', antes), [['ana', 'antes']]);
  assert.deepEqual(quien('MUNOZ LAGOS JOSE', () => ['hijo']), [['hijo', 'antes'], ['papa', 'completo']], 'primero lo anterior, y su propio nombre queda como alternativa');
  assert.equal(calzaNombre(ana, T('SOTO')), null, 'una sola palabra no alcanza');
});

const comp = { id: 'k1', cuota: 30000, periodicidad: 'mensual', inicio: '2026-11-10', fin: null, activo: true };
test('para qué es: la terminación en 1 manda, y la duda se dice', () => {
  assert.equal(terminaEnTemplo(30001), true); assert.equal(terminaEnTemplo(30000), false); assert.equal(terminaEnTemplo(1), true); assert.equal(terminaEnTemplo(-30001), false);
  assert.equal(paraQueEs(30001, comp), 'cuota'); assert.equal(paraQueEs(45001, comp), 'cuota'); assert.equal(paraQueEs(30001), 'aporte');
  assert.equal(paraQueEs(10000, comp), 'ofrenda'); assert.equal(paraQueEs(10000), 'ofrenda');
  assert.equal(paraQueEs(30000, comp), 'duda'); assert.equal(paraQueEs(60000, comp), 'duda');
});
test('el mes que toca: el más antiguo sin cubrir desde el registro oficial; si está al día, el que sigue', () => {
  const r = (periodo_cuota, monto = 30001, o = {}) => ({ compromiso_id: 'k1', estado: 'vigente', clase: 'cuota', periodo_cuota, monto, ...o }), INI = '2027-01-01';
  assert.equal(mesPorPagar(comp, [], '2027-01-05', INI), '2027-01');
  assert.equal(mesPorPagar(comp, [], '2027-03-05', INI), '2027-01', 'debe enero y febrero: se cubre enero');
  assert.equal(mesPorPagar(comp, [r('2027-01')], '2027-03-05', INI), '2027-02');
  assert.equal(mesPorPagar(comp, [r('2027-01'), r('2027-02'), r('2027-03')], '2027-03-20', INI), '2027-04', 'pago por adelantado');
  assert.equal(mesPorPagar(comp, [r('2027-01', 10000)], '2027-01-20', INI), '2027-01', 'un abono parcial no cubre el mes');
  assert.equal(mesPorPagar(comp, [r('2027-01', 30001, { estado: 'anulado' })], '2027-01-20', INI), '2027-01', 'un recibo anulado no cuenta');
  assert.equal(mesPorPagar({ ...comp, inicio: '2026-12-01' }, [r('2026-12')], '2027-12-31', '2026-12-01'), '2027-01', 'pasa de un año al otro');
  assert.equal(mesPorPagar({ ...comp, periodicidad: 'semanal' }, [], '2027-03-05', INI), '2027-03'); assert.equal(mesPorPagar(null, [], '2027-03-05', INI), '2027-03');
  assert.equal(mesPorPagar({ ...comp, fin: '2027-01-31' }, [r('2027-01')], '2027-01-31', INI), '2027-01', 'no propone un mes después del término del compromiso');
});

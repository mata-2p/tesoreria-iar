// Partes puras de los controles de fecha y de lista (web/controles.js): leer lo escrito, calendario y buscador.
import test from 'node:test'; import assert from 'node:assert/strict';
import { leerFecha, mostrarFecha, sumarDias, sumarMeses, diaSemana, fechaLarga, semanas, acotar, filtrarOpciones, BUSCAR_DESDE } from '../web/controles.js';

test('se lee la fecha como se escribe en Chile: día, mes y año', () => {
  for (const [txt, iso] of [['15-12-2026', '2026-12-15'], ['15/12/2026', '2026-12-15'], ['15.12.2026', '2026-12-15'], ['3/2/2026', '2026-02-03'], ['15122026', '2026-12-15'],
    ['15 12 2026', '2026-12-15'], ['15/12/26', '2026-12-15'], ['2026-12-15', '2026-12-15'], [' 1-1-2027 ', '2027-01-01'], ['29-02-2028', '2028-02-29']]) assert.equal(leerFecha(txt), iso, txt);
  assert.equal(leerFecha(''), '', 'vacío es vacío, no un error');
  for (const malo of ['31-02-2026', '29-02-2027', '00-12-2026', '15-13-2026', '12/15/2026', 'mañana', '1512', '2026-12-32']) assert.equal(leerFecha(malo), null, malo);
});
test('la fecha se muestra día-mes-año, como en el resto de la app', () => {
  assert.equal(mostrarFecha('2026-02-03'), '03-02-2026'); assert.equal(mostrarFecha(''), ''); assert.equal(mostrarFecha('cualquier cosa'), '');
});
test('cuentas del calendario: días, meses, semana que parte el lunes', () => {
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01'); assert.equal(sumarDias('2028-03-01', -1), '2028-02-29');
  assert.equal(sumarMeses('2026-01-31', 1), '2026-02-28', 'el 31 de enero más un mes es el último día de febrero');
  assert.equal(sumarMeses('2026-12-15', -12), '2025-12-15'); assert.equal(sumarMeses('2026-12-15', 1), '2027-01-15');
  assert.equal(diaSemana('2026-12-14'), 0, 'el 14-12-2026 es lunes'); assert.equal(diaSemana('2026-12-20'), 6, 'el 20-12-2026 es domingo');
  assert.equal(fechaLarga('2026-12-15'), 'martes 15 de diciembre de 2026');
  const s = semanas(2026, 11);
  assert.equal(s.length, 6); assert.ok(s.every(f => f.length === 7 && diaSemana(f[0]) === 0), 'seis semanas, cada una de lunes a domingo');
  assert.equal(s[0][0], '2026-11-30', 'diciembre de 2026 parte el martes 1: la primera fila empieza el lunes 30 de noviembre');
  assert.ok(s.flat().includes('2026-12-31'));
  assert.equal(acotar('2027-01-01', '', '2026-12-15'), '2026-12-15'); assert.equal(acotar('1999-01-01', '2000-01-01', ''), '2000-01-01'); assert.equal(acotar('2026-05-05', '', ''), '2026-05-05');
});
test('el buscador de una lista no distingue tildes ni mayúsculas y pide todas las palabras', () => {
  const l = ['Categorías', 'Cierres de mes', 'Comprobantes adjuntos', 'Líneas de cartola', 'Movimientos'].map(t => ({ t }));
  assert.deepEqual(filtrarOpciones(l, 'categoria').map(o => o.t), ['Categorías']);
  assert.deepEqual(filtrarOpciones(l, 'LINEAS cartola').map(o => o.t), ['Líneas de cartola']);
  assert.deepEqual(filtrarOpciones(l, 'de').map(o => o.t), ['Cierres de mes', 'Líneas de cartola']);
  assert.equal(filtrarOpciones(l, '  ').length, l.length, 'sin nada escrito están todas');
  assert.equal(filtrarOpciones(l, 'zzz').length, 0);
  assert.ok(BUSCAR_DESDE >= 8 && BUSCAR_DESDE <= 12, 'el buscador aparece cuando la lista ya no se abarca de un vistazo');
});
test('el botón de archivo dice qué se puede adjuntar, en español', async () => {
  const { textoArchivo, nombreArchivos } = await import('../web/controles.js');
  assert.equal(textoArchivo('image/jpeg,image/png,image/webp,application/pdf'), 'Elegir foto o PDF');
  assert.equal(textoArchivo('image/*', true), 'Elegir fotos');
  assert.equal(textoArchivo('.csv,.xlsx'), 'Elegir planilla');
  assert.equal(textoArchivo(''), 'Elegir archivo'); assert.equal(textoArchivo('', true), 'Elegir archivos'); assert.equal(textoArchivo('', true, true), 'Elegir carpeta');
  assert.equal(nombreArchivos([], true), 'Ninguna carpeta elegida'); assert.equal(nombreArchivos([{ webkitRelativePath: 'TESORERIA/8_JUNIO/a.pdf' }, {}], true), 'TESORERIA: 2 archivos');
  assert.equal(nombreArchivos([]), 'Ningún archivo elegido'); assert.equal(nombreArchivos([{ name: 'boleta.jpg' }]), 'boleta.jpg'); assert.equal(nombreArchivos([{}, {}]), '2 archivos elegidos');
});

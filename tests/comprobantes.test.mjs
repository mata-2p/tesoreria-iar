// Comprobantes de la carga inicial (web/comprobantes.js): cómo se une cada archivo de la carpeta de la tesorería
// anterior con su movimiento. Los nombres imitan la forma de los reales; ninguno es un dato real.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mesDeCarpeta, numerosDelNombre, fechaDelNombre, leerIndiceTalonarios, unirComprobantes, planDeSubida, medidaFinal, nombreComprimido, MAX_BYTES } from '../web/comprobantes.js';

test('el mes sale del nombre de la carpeta, aunque venga mal escrito', () => {
  assert.equal(mesDeCarpeta('8_JUNIO_2025_Rev._17-11-2026'), '2025-06');
  assert.equal(mesDeCarpeta('5_MARZO 2025'), '2025-03');
  assert.equal(mesDeCarpeta('12_OCTUBRRE_2025'), '2025-10', '«OCTUBRRE» se lee como octubre');
  assert.equal(mesDeCarpeta('1_NOVIEMBRE_2024_Rev._14-12-2026'), '2024-11');
  assert.equal(mesDeCarpeta('COMPRA IGLESIA'), null); assert.equal(mesDeCarpeta('RADIO'), null);
});
test('los números del mes salen del comienzo del nombre del archivo', () => {
  assert.deepEqual(numerosDelNombre('13) Egreso Boleta ferreteria.pdf'), [13]);
  assert.deepEqual(numerosDelNombre('12_Ingreso_Ofrenda_02-06-2025.pdf'), [12]);
  assert.deepEqual(numerosDelNombre('9 y 10) Informe ofrendas.pdf'), [9, 10]);
  assert.deepEqual(numerosDelNombre('13_Y_14)Transferencias.png'), [13, 14]);
  assert.deepEqual(numerosDelNombre('3 y 6) Pagos.pdf'), [3, 4, 5, 6]);
  assert.deepEqual(numerosDelNombre('Escritura compraventa.pdf'), []);
  assert.deepEqual(numerosDelNombre('2025 resumen.pdf'), [], 'un año al comienzo no es un número del mes');
});
test('fecha escrita en el nombre e índice de las fotos de los talonarios', () => {
  assert.equal(fechaDelNombre('24) INGRESO_OFRENDA_24-11-2024.pdf'), '2024-11-24');
  assert.equal(fechaDelNombre('Boleta 3-2-25.jpg'), '2025-02-03'); assert.equal(fechaDelNombre('sin fecha.pdf'), null);
  const ix = leerIndiceTalonarios('﻿Archivo original;Archivo nuevo;Serie;Folios\nIMG_1.jpg;Recibos_templo_01_folios_025-028_a.jpg;1;25 26 27 28\nIMG_2.jpg;Recibos_templo_02_folios_003-004_b.jpg;2;3,4\n');
  assert.deepEqual(ix['Recibos_templo_01_folios_025-028_a.jpg'], { serie: 1, folios: [25, 26, 27, 28] });
  assert.deepEqual(ix['Recibos_templo_02_folios_003-004_b.jpg'], { serie: 2, folios: [3, 4] });
  assert.deepEqual(leerIndiceTalonarios(''), {}); assert.deepEqual(leerIndiceTalonarios('otra;cosa\n1;2'), {});
});

const F = new Map([['GEN-2025-06-13', { id: 'm13', fecha: '2025-06-15' }], ['GEN-2025-06-09', { id: 'm9', fecha: '2025-06-08' }], ['GEN-2025-06-10', { id: 'm10', fecha: '2025-06-08' }],
  ['RAD-2024-03-P', { id: 'r3', fecha: '2024-03-10' }], ['TPL-R1-0025', { id: 't25', fecha: '2025-01-05' }], ['TPL-R1-0026', { id: 't26', fecha: '2025-01-05' }], ['TPL-R2-0003', { id: 'u3', fecha: '2025-02-01' }],
  ['GEN-2024-11-24', { id: 'm24', fecha: '2024-11-24' }]]);
const IX = { 'Recibos_templo_02_folios_003-004_b.jpg': { serie: 2, folios: [3, 4] } };
const un = (ruta, bytes = 1000) => unirComprobantes([{ ruta, bytes }], F, IX)[0];

test('fondo general: carpeta del mes + número del archivo', () => {
  assert.deepEqual(un('TESORERIA/8_JUNIO_2025_Rev._17-11-2026/13) Egreso Boleta.pdf').folios, ['GEN-2025-06-13']);
  assert.deepEqual(un('TESORERIA/8_JUNIO_2025/9 y 10) Informe.pdf').folios, ['GEN-2025-06-09', 'GEN-2025-06-10']);
  const r = un('TESORERIA/1_NOVIEMBRE_2024_Rev._14-12-2026/24) INGRESO_OFRENDA_24-11-2024.pdf');
  assert.deepEqual(r.folios, ['GEN-2024-11-24']); assert.equal(r.motivo, ''); assert.equal(r.aviso, '');
  assert.match(un('TESORERIA/8_JUNIO_2025/44) Algo.pdf').motivo, /No hay en la carga un movimiento GEN-2025-06-44/);
  assert.match(un('TESORERIA/8_JUNIO_2025/Resumen del mes.pdf').motivo, /no empieza con su número/);
  assert.match(un('TESORERIA/COMPRA IGLESIA/Escritura.pdf').motivo, /carpeta de mes/);
});
test('avisa cuando calza solo una parte o la fecha del nombre está lejos de la del movimiento', () => {
  assert.match(un('T/8_JUNIO_2025/13 y 14) Dos.pdf').aviso, /Faltan en la carga: GEN-2025-06-14/);
  assert.match(un('T/8_JUNIO_2025/13) Boleta_02-01-2025.pdf').aviso, /dice 02-01-2025/);
});
test('radio y talonarios del templo', () => {
  assert.deepEqual(un('T/RADIO/2024/3-MARZO 2024.png').folios, ['RAD-2024-03-P']);
  const t = un('T/FOTOS_RECIBOS_TEMPLO/Recibos_templo_01_folios_025-028_a.jpg');
  assert.deepEqual(t.buscados, ['TPL-R1-0025', 'TPL-R1-0026', 'TPL-R1-0027', 'TPL-R1-0028']); assert.deepEqual(t.folios, ['TPL-R1-0025', 'TPL-R1-0026']);
  assert.match(t.aviso, /Sin el índice/, 'sin índice se supone la serie 1 y se avisa');
  assert.deepEqual(un('T/FOTOS/Recibos_templo_02_folios_003-004_b.jpg').folios, ['TPL-R2-0003'], 'con índice, la serie es la del índice');
});
test('lo que no se puede adjuntar dice por qué, y lo del sistema no se muestra', () => {
  assert.match(un('T/RADIO/aportes.zip').motivo, /descomprímelo/);
  assert.match(un('T/8_JUNIO_2025/13) Acta.docx').motivo, /guárdalo como PDF/);
  assert.match(un('T/8_JUNIO_2025/13) Grande.pdf', MAX_BYTES + 1).motivo, /10 MB/);
  assert.equal(un('T/8_JUNIO_2025/.DS_Store').oculto, true); assert.equal(un('T/8_JUNIO_2025/Thumbs.db').oculto, true);
  assert.equal(un('T/FOTOS/INDICE_FOTOS_RECIBOS_TEMPLO.csv').indice, true);
});
test('el plan sube una copia por movimiento y salta lo que ya está adjunto', () => {
  const filas = unirComprobantes([{ ruta: 'T/8_JUNIO_2025/9 y 10) Informe.pdf' }, { ruta: 'T/8_JUNIO_2025/13) Boleta.pdf' }, { ruta: 'T/8_JUNIO_2025/Nada.pdf' }], F);
  const p = planDeSubida(filas, F, (id, nombre) => id === 'm13' && nombre === '13) Boleta.pdf');
  assert.deepEqual(p.subir.map(x => x.movimiento), ['m9', 'm10']); assert.deepEqual(p.repetidos.map(x => x.movimiento), ['m13']);
});
test('las fotos se achican a 2.000 px por el lado mayor, sin agrandar las chicas', () => {
  assert.deepEqual(medidaFinal(4000, 3000), [2000, 1500]); assert.deepEqual(medidaFinal(3024, 4032), [1500, 2000]);
  assert.deepEqual(medidaFinal(1200, 900), [1200, 900]);
  assert.equal(nombreComprimido('IMG_2041.HEIC.jpg', 'image/webp'), 'IMG_2041.HEIC.webp'); assert.equal(nombreComprimido('boleta.png', 'image/jpeg'), 'boleta.jpg');
});

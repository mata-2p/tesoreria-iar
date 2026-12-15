-- Datos de muestra para las pruebas en el navegador. Corre después de tests/correr.sh, sobre la misma base (todo es ficticio).
-- Deja una meta de cada tipo a la vista: una pública, una para los miembros con un pago por aprobar, una cumplida y una archivada.
-- «Hoy» es el día de Chile, igual que en la base. Sin esto, entre las 21 y las 24 horas el servidor de pruebas (que va en UTC)
-- ya está en el día siguiente y la base rechaza el movimiento por tener fecha futura.
set time zone 'America/Santiago';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","email":"tesorero@ejemplo.cl"}', false);
select guardar_meta((select id from metas where nombre = 'Juntar para el techo'), 'Reparar el techo del templo', null, null, null, 5000000, date '2026-10-01', date '2027-06-30',
                    'ambos', 'publico', 'Presupuesto aprobado por el directorio.');
select guardar_meta((select id from metas where nombre = 'Hipoteca: plan 2027'), 'Pagar la hipoteca del templo', null, null, null, null, null, date '2030-12-31', 'ambos', 'miembros');
select registrar_movimiento('egreso', 2, 120000, current_date, 2, 'Cuota 2 hipoteca', (select id from categorias where clave = 'cuota_hipoteca'), 'transferencia', null,
  p_cuota => (select c.id from cuotas_obligacion c join obligaciones o on o.id = c.obligacion_id where o.nombre = 'Hipoteca del templo' and c.numero = 2));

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
-- Cartola de la cuenta del tesorero: una línea que calza con la cuota de la hipoteca y queda conciliada, y dos que esperan.
-- Las tres últimas vienen como las entrega Mercado Pago, con el nombre de quien transfirió: una cuota (termina en 1), el monto de una cuota sin el 1 y una ofrenda de alguien sin ficha.
-- Sin esto la pantalla de Cartola se probaba siempre vacía.
select importar_cartola(2, jsonb_build_array(
  jsonb_build_object('fecha', current_date, 'descripcion', 'TRANSF A BANCO HIPOTECARIO', 'documento', '100201', 'monto', -120000, 'saldo', 880000),
  jsonb_build_object('fecha', current_date, 'descripcion', 'COMISION MANTENCION CUENTA', 'documento', '100202', 'monto', -2990, 'saldo', 877010),
  jsonb_build_object('fecha', current_date - 1, 'descripcion', 'ABONO TRANSFERENCIA DE TERCEROS', 'documento', '100203', 'monto', 35000, 'saldo', 912010),
  jsonb_build_object('fecha', current_date, 'descripcion', 'Transferencia recibida · EJEMPLO APORTANTE', 'documento', '900000000001', 'monto', 50001),
  jsonb_build_object('fecha', current_date, 'descripcion', 'Transferencia recibida · APORTANTE OTRA', 'documento', '900000000002', 'monto', 30000),
  jsonb_build_object('fecha', current_date, 'descripcion', 'Transferencia recibida · NADIE CONOCIDO PEDRO', 'documento', '900000000003', 'monto', 12000)));
select conciliar((select id from movimientos where glosa = 'Cuota 2 hipoteca' and custodia_id = 2 and monto = 120000 and estado in ('vigente', 'por_aprobar') and not conciliado order by folio desc limit 1),
                 (select id from cartola_lineas where documento = '100201'));

-- Quienes tienen usuario ya aceptaron el aviso de datos vigente (web/guia.js, AVISO_DATOS.version): así las pruebas entran directo.
-- La pantalla del aviso se prueba aparte (tests/navegador/consentimiento.mjs), con una persona que aún no responde.
reset role;
insert into consentimientos (persona_id, version, texto_sha256, decision)
select p.id, '2026-12.1', repeat('0', 64), 'acepta' from personas p
 where p.user_id is not null and p.tipo = 'persona' and not p.anonimizado
   and not coalesce((select c.decision = 'acepta' and c.version = '2026-12.1' from consentimientos c where c.persona_id = p.id order by c.created_at desc, c.id desc limit 1), false);

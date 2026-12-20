-- Reglas del estatuto que la base hace cumplir (diciembre 2026). Corre después de las demás pruebas, sobre la misma base.
-- Art. 22 d) y e): un préstamo o una hipoteca necesitan acuerdo de la asamblea.
-- Art. 26 b): el tesorero gira de la cuenta de la iglesia junto con el presidente.
-- Art. 26 e): el tesorero lleva el inventario de los bienes.
-- Cada línea "ok" es una regla que la base hizo cumplir. "FAIL" indica una regla rota. Todos los nombres son ficticios.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set T '''11111111-1111-1111-1111-111111111111'',''tesorero@ejemplo.cl'''
\set A '''22222222-2222-2222-2222-222222222222'',''presidente@ejemplo.cl'''
\set B '''33333333-3333-3333-3333-333333333333'',''director@ejemplo.cl'''
\set C '''44444444-4444-4444-4444-444444444444'',''contadora@ejemplo.cl'''
\set V '''77777777-7777-7777-7777-777777777777'',''revisora@ejemplo.cl'''
\set S '''99999999-9999-9999-9999-999999999999'',''secretario@ejemplo.cl'''
\set X '''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'',''pastor@ejemplo.cl'''
set role authenticated;
create temporary view t_mes as select to_char(current_date, 'YYYY-MM') as hoy, to_char(current_date - 31, 'YYYY-MM') as antes,
  to_char(current_date - 40 - interval '1 month', 'YYYY-MM') as mucho_antes;

-- ===== Art. 22: deudas con acuerdo de asamblea =====
select t_as(:T);
insert into t_ids select 'asa2', registrar_acuerdo(current_date - 45, 'asamblea', 'Asamblea 3/2026', 'Autoriza un préstamo para el techo');
select t_fail($q$select guardar_obligacion('prestamo', 'Préstamo con acuerdo de directorio', 'Banco Ejemplo', null, null, 1, 200000, current_date, null, p_acuerdo => t_id('acu'))$q$,
              'D1 un préstamo no se respalda con un acuerdo del directorio');
insert into t_ids select 'pe1', guardar_obligacion('prestamo', 'Préstamo sin acuerdo', 'Hermano Ejemplo', null, null, 1, 150000, current_date - 40, null);
insert into t_ids select 'ot1', guardar_obligacion('otra', 'Deuda con la imprenta', 'Imprenta Ejemplo', null, null, 1, 30000, current_date - 40, null);
select t_ok((select count(*) = 1 from pendientes((select hoy from t_mes)) p where p.tipo = 'deuda_sin_acuerdo' and p.id = t_id('pe1') and p.justificacion is null),
            'D2 un préstamo sin acuerdo de asamblea queda en los pendientes del mes');
select t_ok((select count(*) = 1 from pendientes((select antes from t_mes)) p where p.tipo = 'deuda_sin_acuerdo' and p.id = t_id('pe1')),
            'D2 también en los meses anteriores, desde que empezó la deuda');
select t_ok((select count(*) = 0 from pendientes((select mucho_antes from t_mes)) p where p.id = t_id('pe1')),
            'D2 no aparece en los meses antes de que existiera');
select t_ok((select count(*) = 0 from pendientes((select hoy from t_mes)) p where p.id in (t_id('ot1'), t_id('hip'))),
            'D3 una deuda de otro tipo o una hipoteca con su acuerdo no quedan pendientes');
select t_fail($q$select justificar(t_id('pe1'), 'corto')$q$, 'D4 la justificación de una deuda también pide al menos 10 caracteres');
select justificar(t_id('pe1'), 'Préstamo anterior al estatuto; se lleva a la asamblea de marzo');
select t_ok((select justificacion = 'Préstamo anterior al estatuto; se lleva a la asamblea de marzo' from pendientes((select hoy from t_mes)) p where p.id = t_id('pe1')),
            'D4 la deuda justificada sigue en el cierre, con su justificación');
select t_fail($q$select enlazar_acuerdo_obligacion(t_id('pe1'), t_id('acu'))$q$, 'D5 no se enlaza un acuerdo del directorio');
select t_as(:C);
select t_fail($q$select enlazar_acuerdo_obligacion(t_id('pe1'), t_id('asa2'))$q$, 'D6 un contador no enlaza acuerdos');
select t_as(:S);
select enlazar_acuerdo_obligacion(t_id('pe1'), t_id('asa2'));
select t_ok((select acuerdo_id = t_id('asa2') from obligaciones where id = t_id('pe1')), 'D7 el secretario enlaza el acuerdo de asamblea a la deuda');
select t_ok((select count(*) = 0 from pendientes((select hoy from t_mes)) p where p.id = t_id('pe1')), 'D7 con su acuerdo, la deuda sale de los pendientes');
select t_fail($q$select enlazar_acuerdo_obligacion(t_id('pe1'), t_id('asa'))$q$, 'D8 un acuerdo enlazado no se cambia');
select t_as(:T);
select t_fail($q$select justificar(t_id('pe1'), 'Otra justificación cualquiera')$q$, 'D8 una deuda con su acuerdo ya no se justifica');
insert into t_ids select 'pe2', guardar_obligacion('hipoteca', 'Hipoteca con acuerdo', 'Banco Ejemplo', null, null, 2, 500000, current_date, 5, p_acuerdo => t_id('asa2'));
select t_ok((select acuerdo_id = t_id('asa2') from obligaciones where id = t_id('pe2')), 'D9 la deuda se puede crear ya con su acuerdo de asamblea');
select t_ok((select bool_or(x ->> 'acuerdo' = 'Asamblea 2/2026 · 27-09-2026') from jsonb_array_elements(balance_anual(2026) -> 'obligaciones') x),
            'D10 el balance anual muestra el acuerdo de cada deuda');
select t_fail($q$update obligaciones set acuerdo_id = null where id = t_id('pe1')$q$, 'D11 la app no escribe la tabla de deudas');

-- ===== Art. 26 b): giros de la cuenta de la iglesia =====
select t_as(:T);
insert into t_ids select 'cc_' || guardar_custodia(null, 'Cuenta corriente de la iglesia', 'cuenta_iglesia', null, null), null;
create temporary view t_cc as select (select id from custodias where nombre = 'Cuenta corriente de la iglesia') as cc;
-- con un tope alto se ve que la regla no depende del monto
select guardar_config(iglesia, rut, fecha_inicio, plazo_registro_dias, 500000, exigir_2fa, dias_gracia_cierre, url_publica) from config;
select t_as(:T);
insert into t_ids select 'eg0', registrar_movimiento('ingreso', 1, 300000, current_date, (select cc from t_cc), 'Depósito de ofrendas', (select id from categorias where clave = 'ofrenda_culto'), 'transferencia');
select t_ok((select estado = 'vigente' from movimientos where id = t_id('eg0')), 'G1 un depósito en la cuenta de la iglesia no espera aprobación');
insert into t_ids select 'eg1', registrar_movimiento('egreso', 1, 10000, current_date, 1, 'Útiles pagados con la caja', (select id from categorias where nombre = 'Aseo'), 'efectivo', t_id('E'));
select t_ok((select estado = 'vigente' from movimientos where id = t_id('eg1')), 'G2 bajo el tope, un gasto pagado con la caja no espera aprobación');
insert into t_ids select 'eg2', registrar_movimiento('egreso', 1, 10000, current_date, (select cc from t_cc), 'Útiles pagados con la cuenta', (select id from categorias where nombre = 'Aseo'), 'transferencia', t_id('E'));
select t_ok((select estado = 'por_aprobar' from movimientos where id = t_id('eg2')), 'G2 el mismo gasto pagado desde la cuenta de la iglesia espera la aprobación');
select t_as(:A);
select t_fail($q$select aprobar_movimiento(t_id('eg2'), true)$q$, 'G3 sin presidente indicado, nadie aprueba un giro de la cuenta de la iglesia');

-- quién es el presidente
select t_as(:T);
insert into t_ids select 'eleccion', registrar_acuerdo(current_date - 4, 'asamblea', 'Asamblea 4/2026', 'Elige presidente al hermano Presidente Ejemplo');
select t_as(:S);
select t_fail($q$select designar_presidente(t_id('A'), t_id('eleccion'))$q$, 'G4 solo el administrador indica quién es el presidente');
select t_as(:T);
select t_fail($q$select designar_presidente(t_id('A'), t_id('acu'))$q$, 'G4 el presidente se indica con un acuerdo de la asamblea');
select t_fail($q$select designar_presidente(t_id('X'), t_id('eleccion'))$q$, 'G4 el presidente debe ser aprobador');
select t_fail($q$select designar_presidente(t_id('W'), t_id('eleccion'))$q$, 'G4 el presidente necesita su usuario en la app');
select t_fail($q$select designar_presidente(t_id('E'), t_id('eleccion'))$q$, 'G4 una entidad no es presidente');
select designar_presidente(t_id('A'), t_id('eleccion'));
select t_ok((select presidente_id = t_id('A') and presidente_acuerdo_id = t_id('eleccion') from config), 'G4 queda indicado el presidente con su acuerdo');
select t_ok(exists (select 1 from bitacora where tabla = 'config' and datos ? 'presidente_id'), 'G4 el cambio de presidente queda en la bitácora');
select t_fail($q$update config set presidente_id = t_id('B') where id = 1$q$, 'G5 la app no escribe la configuración');

-- solo el presidente aprueba lo que sale de la cuenta
select t_as(:B);
select t_fail($q$select aprobar_movimiento(t_id('eg2'), true)$q$, 'G6 otro aprobador no aprueba un giro de la cuenta de la iglesia');
select t_as(:A);
select aprobar_movimiento(t_id('eg2'), true);
select t_ok((select estado = 'vigente' and aprobado_por = t_id('A') from movimientos where id = t_id('eg2')), 'G6 el presidente aprueba el giro');
select t_as(:T);
insert into t_ids select 'eg3', registrar_movimiento('traspaso', 1, 20000, current_date, (select cc from t_cc), 'Retiro para la caja', p_custodia_destino => 1);
insert into t_ids select 'eg4', registrar_movimiento('traspaso', 1, 5000, current_date, 1, 'Depósito de la caja', p_custodia_destino => (select cc from t_cc));
select t_ok((select estado = 'por_aprobar' from movimientos where id = t_id('eg3')) and (select estado = 'vigente' from movimientos where id = t_id('eg4')),
            'G7 un retiro de la cuenta de la iglesia espera al presidente; un depósito no');
select t_as(:B);
select t_fail($q$select aprobar_movimiento(t_id('eg3'), true)$q$, 'G7 otro aprobador no aprueba un retiro de la cuenta');
select t_as(:A);
select aprobar_movimiento(t_id('eg3'), true);
-- un pago al presidente o a su familia: él no lo aprueba; lo aprueba otro aprobador, con el acuerdo
select t_as(:T);
insert into t_ids select 'eg5', registrar_movimiento('egreso', 1, 15000, current_date, (select cc from t_cc), 'Reembolso a la esposa del presidente',
  (select id from categorias where nombre = 'Aseo'), 'transferencia', t_id('W'), t_id('acu'));
select t_as(:A);
select t_fail($q$select aprobar_movimiento(t_id('eg5'), true)$q$, 'G8 el presidente no aprueba un pago a su familia');
select t_as(:B);
select aprobar_movimiento(t_id('eg5'), true);
select t_ok((select estado = 'vigente' and aprobado_por = t_id('B') from movimientos where id = t_id('eg5')), 'G8 ese pago lo aprueba otro aprobador, con el acuerdo');
-- la entrega de una ofrenda con su acuerdo es dinero que pasa: no espera al presidente
select t_as(:T);
insert into t_ids select 'eg6', registrar_movimiento('egreso', 1, 1000, current_date, (select cc from t_cc), 'Entrega de ofrenda pastoral',
  (select id from categorias where clave = 'entrega_pastoral'), 'transferencia', t_id('X'), t_id('acu'));
select t_ok((select estado = 'vigente' and entrega_estado = 'por_confirmar' from movimientos where id = t_id('eg6')),
            'G9 una entrega de ofrenda con su acuerdo no espera al presidente: la confirma quien la recibe');

-- el tipo de cuenta no se cambia para esquivar la regla
select t_fail($q$select guardar_custodia((select cc from t_cc), 'Cuenta corriente de la iglesia', 'cuenta_personal', null, null)$q$,
              'G10 una cuenta de la iglesia con movimientos no deja de serlo');
select t_fail($q$select guardar_custodia(1, 'Caja tesorería', 'cuenta_iglesia', null, null)$q$, 'G10 una custodia con movimientos no pasa a ser cuenta de la iglesia');
insert into t_ids select 'cc_nueva_' || guardar_custodia(null, 'Cuenta nueva sin uso', 'cuenta_personal', null, null), null;
select t_ok(guardar_custodia((select id from custodias where nombre = 'Cuenta nueva sin uso'), 'Cuenta nueva sin uso', 'cuenta_iglesia', null, null) is not null,
            'G10 una custodia sin movimientos sí puede corregir su tipo');
select guardar_custodia(1, 'Caja tesorería', 'caja', null, null, true);
select t_ok(true, 'G10 el resto de la ficha de la custodia se sigue editando');

-- ===== Art. 26 e): inventario de bienes =====
select t_as(:S);
select t_fail($q$select guardar_bien(null, 'Mesa de sonido', 'sonido', 1, 'Templo', null, current_date, 450000, 'compra', null, 'bueno')$q$, 'I1 solo el tesorero lleva el inventario');
select t_as(:T);
insert into t_ids select 'bi1', guardar_bien(null, 'Mesa de sonido de 16 canales', 'sonido', 1, 'Templo, al fondo', t_id('A'), null, 10000, 'compra', t_id('eg1'), 'bueno');
select t_ok((select folio = 1 and fecha_adquisicion = (select fecha from movimientos where id = t_id('eg1')) and movimiento_id = t_id('eg1') from bienes where id = t_id('bi1')),
            'I2 el bien recibe su folio y, si no se indica, la fecha del pago con que se compró');
select t_fail($q$select guardar_bien(null, 'Parlante', 'sonido', 2, null, null, null, 10000, 'compra', t_id('eg0'), 'bueno')$q$, 'I3 el pago enlazado debe ser un egreso');
select t_fail($q$select guardar_bien(null, 'Sillas donadas', 'mobiliario', 40, null, null, current_date, null, 'donacion', t_id('eg1'), 'bueno')$q$, 'I3 un bien donado no se enlaza a un pago');
select t_fail($q$select guardar_bien(null, 'Proyector', 'computacion', 1, null, null, current_date + 3, null, 'compra', null, 'bueno')$q$, 'I4 la fecha de llegada no puede ser futura');
select t_fail($q$select guardar_bien(null, 'TV', 'computacion', 1, null, null, current_date, null, 'compra', null, 'bueno')$q$, 'I4 el nombre pide al menos 3 letras');
select t_fail($q$select guardar_bien(null, 'Guitarra', 'otra cosa', 1, null, null, current_date, null, 'compra', null, 'bueno')$q$, 'I4 la categoría debe ser una de la lista');
insert into t_ids select 'bi2', guardar_bien(null, 'Sillas plásticas', 'mobiliario', 40, 'Salón', null, current_date - 20, null, 'donacion', null, 'regular', 'Donadas por la familia Ejemplo');
select guardar_bien(t_id('bi1'), 'Mesa de sonido de 16 canales', 'sonido', 1, 'Bodega', t_id('A'), null, 10000, 'compra', t_id('eg1'), 'regular');
select t_ok((select ubicacion = 'Bodega' and estado = 'regular' from bienes where id = t_id('bi1'))
            and exists (select 1 from bitacora where tabla = 'bienes' and registro = t_id('bi1')::text and accion = 'UPDATE'),
            'I5 cambiar dónde está o su estado queda en la bitácora');
select t_fail($q$select dar_baja_bien(t_id('bi2'), current_date, 'rota')$q$, 'I6 la baja pide un motivo de al menos 5 letras');
select t_fail($q$select dar_baja_bien(t_id('bi2'), current_date + 1, 'Se rompieron con el uso')$q$, 'I6 la baja no puede ser futura');
select t_fail($q$select dar_baja_bien(t_id('bi2'), current_date - 30, 'Se rompieron con el uso')$q$, 'I6 la baja no es anterior a la llegada del bien');
select dar_baja_bien(t_id('bi2'), current_date, 'Se rompieron con el uso');
select t_ok((select baja_fecha = current_date and baja_por = t_id('T') from bienes where id = t_id('bi2')), 'I7 la baja guarda la fecha, el motivo y quién la dio');
select t_fail($q$select dar_baja_bien(t_id('bi2'), current_date, 'Otra vez de baja')$q$, 'I8 un bien no se da de baja dos veces');
select t_fail($q$select guardar_bien(t_id('bi2'), 'Sillas plásticas', 'mobiliario', 40, 'Salón', null, current_date - 20, null, 'donacion', null, 'bueno')$q$,
              'I8 un bien dado de baja ya no se edita');
select t_ok((select (x -> 'inventario' ->> 'bienes')::int >= 1 and (x -> 'inventario' ->> 'valor')::bigint >= 10000
                and exists (select 1 from jsonb_array_elements(x -> 'inventario' -> 'bajas') b where b ->> 'nombre' = 'Sillas plásticas' and b ->> 'motivo' = 'Se rompieron con el uso')
               from (select balance_anual(extract(year from current_date)::int) x) q),
            'I9 el balance anual trae el inventario al cierre y las bajas del año con su motivo');
select t_fail($q$update bienes set valor = 0 where id = t_id('bi1')$q$, 'I10 la app no escribe la tabla de bienes');
select t_as(:V);
select t_ok((select count(*) >= 2 from bienes), 'I11 la comisión revisora ve el inventario');
select t_as(:C);
select t_ok((select count(*) = 0 from bienes), 'I11 quien solo cuenta ofrendas no ve el inventario');
select t_as(:X);
select t_ok((select count(*) = 0 from bienes), 'I11 un miembro sin rol de tesorería no ve el inventario');
reset role;
select t_fail($q$delete from bienes where id = t_id('bi2')$q$, 'I12 un bien no se borra, ni siquiera desde la base');
set role authenticated;
select t_as(:T);

-- deja el tope como estaba y revisa la bitácora
select guardar_config(iglesia, rut, fecha_inicio, plazo_registro_dias, 0, exigir_2fa, dias_gracia_cierre, url_publica) from config;
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'G11 la bitácora sigue íntegra después de estas pruebas');

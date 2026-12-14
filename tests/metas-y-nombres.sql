-- Nombres por partes y metas (diciembre 2026). Corre después de aceptacion.sql y endurecimiento.sql, sobre la misma base.
-- Cada línea "ok" es una regla que la base hizo cumplir. "FAIL" indica una regla rota. Todos los nombres son ficticios.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set T '''11111111-1111-1111-1111-111111111111'',''tesorero@ejemplo.cl'''
\set A '''22222222-2222-2222-2222-222222222222'',''presidente@ejemplo.cl'''
\set B '''33333333-3333-3333-3333-333333333333'',''director@ejemplo.cl'''
\set C '''44444444-4444-4444-4444-444444444444'',''contadora@ejemplo.cl'''
\set V '''77777777-7777-7777-7777-777777777777'',''revisora@ejemplo.cl'''
\set P '''88888888-8888-8888-8888-888888888888'',''aportante@ejemplo.cl'''
\set Z '''eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'',''ajeno@ejemplo.cl'''

-- Estas pruebas también llaman como visitante sin sesión (anon): los ayudantes de prueba deben poder usarse con ese rol.
reset role;
grant execute on function public.t_fail(text, text), public.t_ok(boolean, text), public.t_id(text) to anon;

-- ===== nombres, apellido paterno y apellido materno =====
set role authenticated;
select t_as(:T);
insert into t_ids select 'n1', guardar_persona(null, null, 'persona', null, null, null, null, false, false, null, true,
  p_nombres => '  María   José ', p_apellido_paterno => 'O''Higgins', p_apellido_materno => ' De la Fuente ');
select t_ok((select nombres = 'María José' and apellido_paterno = 'O''Higgins' and apellido_materno = 'De la Fuente'
                    and nombre = 'María José O''Higgins De la Fuente' from personas where id = t_id('n1')),
            'N1 el nombre completo se arma con nombres, apellido paterno y apellido materno, sin espacios de más');
insert into t_ids select 'n2', guardar_persona(null, 'se ignora', 'persona', null, null, null, null, false, false, null, true,
  p_nombres => 'Li', p_apellido_paterno => 'Wu');
select t_ok((select nombre = 'Li Wu' and apellido_materno is null from personas where id = t_id('n2')),
            'N2 el apellido materno es opcional y se aceptan nombres de dos letras');
select t_fail($q$select guardar_persona(null, null, 'persona', null, null, null, null, false, false, null, true, p_nombres => 'Solo Nombres')$q$,
              'N3 falta el apellido paterno');
select t_fail($q$select guardar_persona(null, null, 'persona', null, null, null, null, false, false, null, true, p_apellido_paterno => 'Soto', p_apellido_materno => 'Rey')$q$,
              'N3 faltan los nombres');
select t_fail($q$select guardar_persona(null, null, 'persona', null, null, null, null, false, false, null, true, p_nombres => 'Juan 2', p_apellido_paterno => 'Soto')$q$,
              'N3 un nombre con números');
select t_fail($q$select guardar_persona(null, null, 'persona', null, null, null, null, false, false, null, true, p_nombres => 'Ana', p_apellido_paterno => 'S')$q$,
              'N3 apellido de una letra');
select t_fail(format($q$select guardar_persona(null, null, 'persona', null, null, null, null, false, false, null, true, p_nombres => %L, p_apellido_paterno => 'Soto')$q$, repeat('a', 61)),
              'N3 nombres de más de 60 caracteres');
-- La app publicada antes de este cambio solo envía el nombre completo: sigue funcionando y deja las partes vacías.
insert into t_ids select 'n3', guardar_persona(null, 'Nombre Antiguo Ejemplo', 'persona', null, null, null, null, false, false, null, true);
select t_ok((select nombre = 'Nombre Antiguo Ejemplo' and nombres is null and apellido_paterno is null from personas where id = t_id('n3')),
            'N4 una llamada con solo el nombre completo sigue funcionando y no adivina las partes');
-- Editar con la app anterior: si no cambia el nombre, las partes se conservan; si lo cambia, se vacían (ya no corresponden).
select guardar_persona(t_id('n1'), 'María José O''Higgins De la Fuente', 'persona', null, '9 1111 2222', null, null, false, false, null, true);
select t_ok((select nombres = 'María José' and telefono = '+56911112222' from personas where id = t_id('n1')),
            'N5 editar otro dato sin tocar el nombre conserva nombres y apellidos');
select guardar_persona(t_id('n2'), 'Li Wu Chen', 'persona', null, null, null, null, false, false, null, true);
select t_ok((select nombre = 'Li Wu Chen' and nombres is null and apellido_paterno is null and apellido_materno is null from personas where id = t_id('n2')),
            'N5 cambiar solo el nombre completo vacía las partes, que ya no corresponden');
insert into t_ids select 'n4', guardar_persona(null, 'Ferretería 3M & Cía. Ltda.', 'entidad', p_nombres => 'No', p_apellido_paterno => 'Aplica');
select t_ok((select nombre = 'Ferretería 3M & Cía. Ltda.' and nombres is null and apellido_paterno is null from personas where id = t_id('n4')),
            'N6 una empresa o entidad solo lleva nombre, con los signos que tenga su razón social');
reset role;
select t_fail(format($q$update personas set nombres = 'Otro' where id = %L$q$, t_id('n1')), 'N7 la tabla no acepta partes que no coinciden con el nombre completo');
select t_fail(format($q$update personas set nombres = 'Sola' where id = %L$q$, t_id('n3')), 'N7 la tabla no acepta nombres sin apellido paterno');
set role authenticated;
select anonimizar_persona(t_id('n1'), 'Solicitud de prueba');
select t_ok((select nombres is null and apellido_paterno is null and apellido_materno is null and nombre like 'Persona retirada %' from personas where id = t_id('n1')),
            'N8 retirar los datos de una persona borra también sus nombres y apellidos');

-- ===== una columna agregada después no se toma por alteración =====
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'N9 la bitácora está íntegra antes de agregar una columna');
reset role;
alter table public.fondos add column t_columna_nueva text;
set role authenticated;
select t_ok(not exists (select 1 from verificar_integridad()), 'N9 una columna nueva y vacía no se informa como alteración');
reset role;
alter table public.fondos disable trigger user;
update public.fondos set t_columna_nueva = 'cambio por fuera' where id = 1;
alter table public.fondos enable trigger user;
set role authenticated;
select t_ok(exists (select 1 from verificar_integridad() where problema = 'registro_alterado' and tabla = 'fondos' and registro = '1' and detalle like '%t_columna_nueva%'),
            'N9 llenar por fuera del sistema una columna nueva sí se detecta');
reset role;
alter table public.fondos disable trigger user;
update public.fondos set t_columna_nueva = null where id = 1;
alter table public.fondos enable trigger user;
alter table public.fondos drop column t_columna_nueva;
set role authenticated;
select t_ok(not exists (select 1 from verificar_integridad()), 'N9 la bitácora queda íntegra al dejar todo como estaba');

-- ===== metas: quién las crea y qué se valida =====
select t_as(:P);
select t_fail($q$select guardar_meta(null, 'Pagar la hipoteca', 'deuda', t_id('hip'))$q$, 'M1 un aportante no crea metas');
select t_as(:V);
select t_fail($q$select guardar_meta(null, 'Pagar la hipoteca', 'deuda', t_id('hip'))$q$, 'M1 la comisión revisora no crea metas');
select t_as(:T);
select t_fail($q$select guardar_meta(null, 'Pagar la hipoteca', 'otra', t_id('hip'))$q$, 'M2 tipo de meta desconocido');
select t_fail($q$select guardar_meta(null, 'Pagar la hipoteca', 'deuda')$q$, 'M2 meta de deuda sin deuda');
select t_fail($q$select guardar_meta(null, 'Pa', 'deuda', t_id('hip'))$q$, 'M2 nombre de dos letras');
select t_fail($q$select guardar_meta(null, 'Juntar para el techo', 'recaudacion', null, 2, null, current_date)$q$, 'M2 recaudación sin monto');
select t_fail($q$select guardar_meta(null, 'Juntar para el techo', 'recaudacion', null, 2, 500000)$q$, 'M2 recaudación sin fecha de inicio');
select t_fail($q$select guardar_meta(null, 'Juntar para el techo', 'recaudacion', null, 2, 500000, current_date, current_date - 1)$q$, 'M2 fecha para cumplirla anterior al inicio');
select t_fail($q$select guardar_meta(null, 'Juntar para el techo', 'recaudacion', null, 99, 500000, current_date)$q$, 'M2 fondo que no existe');
select t_fail($q$select guardar_meta(null, 'Juntar para el techo', 'recaudacion', null, 2, 100000000000, current_date)$q$, 'M2 monto de doce cifras');
select t_fail($q$select guardar_meta(null, 'Pagar la hipoteca', 'deuda', t_id('hip'), p_visible => 'todos')$q$, 'M2 visibilidad desconocida');
select t_fail($q$insert into metas (nombre, tipo, obligacion_id, created_by) values ('Directo', 'deuda', t_id('hip'), mi_persona())$q$, 'M3 la app no escribe la tabla de metas directamente');

-- ===== meta de deuda: el avance sale de los pagos vigentes =====
insert into t_ids select 'mh', guardar_meta(null, '  Pagar   la hipoteca del templo ', 'deuda', t_id('hip'), p_hasta => date '2030-12-31');
select t_ok((select nombre = 'Pagar la hipoteca del templo' and visible = 'tesoreria' and mostrar = 'ambos' and activa from metas where id = t_id('mh')),
            'M4 una meta nueva queda activa, la ve solo tesorería y su nombre se guarda sin espacios de más');
select t_ok(exists (select 1 from bitacora where tabla = 'metas' and registro = t_id('mh')::text and accion = 'INSERT'), 'M4 la meta queda en la bitácora');
select t_fail($q$select guardar_meta(null, 'Otra meta de la hipoteca', 'deuda', t_id('hip'))$q$, 'M5 una deuda tiene a lo más una meta activa');
reset role;   -- ayudante de estas pruebas: la meta k tal como la entrega avance_metas() a quien esté llamando
create or replace function public.t_meta(k text) returns jsonb language sql stable as $f$
  select x from jsonb_array_elements(public.avance_metas() -> 'metas') x where x ->> 'id' = public.t_id(k)::text $f$;
grant execute on function public.t_meta(text) to authenticated;
set role authenticated;
select t_as(:T);
-- cuota 1 pagada y aprobada (capital 100.000 de 1.000.000); cuota 2 pendiente
select t_ok((t_meta('mh') ->> 'total')::bigint = 1000000 and (t_meta('mh') ->> 'avance')::bigint = 100000 and (t_meta('mh') ->> 'falta')::bigint = 900000
            and (t_meta('mh') ->> 'pct')::numeric = 10.0 and (t_meta('mh') ->> 'en_tramite')::bigint = 0 and not (t_meta('mh') ->> 'cumplida')::boolean,
            'M6 el avance de la deuda es el capital de las cuotas pagadas');
select t_ok(t_meta('mh') -> 'cuotas' = '{"total": 2, "pagadas": 1, "vencidas": 0}'::jsonb and (t_meta('mh') -> 'proxima' ->> 'numero')::int = 2
            and (t_meta('mh') ->> 'pagado_en_dinero')::bigint = 120000 and (t_meta('mh') ->> 'pagos')::int = 1,
            'M6 informa cuotas pagadas, la próxima cuota y lo pagado en dinero');
reset role;   -- _saldo_obligacion es una función interna: la app no puede llamarla
select t_ok(_saldo_obligacion(t_id('hip')) = 900000, 'M6 lo que falta coincide con el saldo de la deuda');
set role authenticated;
select t_as(:T);
-- un pago que espera aprobación no suma al avance: se informa aparte
insert into t_ids select 'pc2', registrar_movimiento('egreso', 2, 120000, current_date, 2, 'Cuota 2 hipoteca', (select id from categorias where clave = 'cuota_hipoteca'),
  'transferencia', t_id('E'), p_cuota => (select id from cuotas_obligacion where obligacion_id = t_id('hip') and numero = 2));
select t_ok((select estado = 'por_aprobar' from movimientos where id = t_id('pc2')), 'M7 el pago de la cuota 2 queda por aprobar');
select t_ok((t_meta('mh') ->> 'avance')::bigint = 100000 and (t_meta('mh') ->> 'en_tramite')::bigint = 101000 and (t_meta('mh') ->> 'pct')::numeric = 10.0
            and (t_meta('mh') ->> 'pct_tramite')::numeric = 10.1, 'M7 un pago por aprobar no suma al avance y se informa en trámite');
select t_as(:A); select aprobar_movimiento(t_id('pc2'), true); select t_as(:T);
select t_ok((t_meta('mh') ->> 'avance')::bigint = 201000 and (t_meta('mh') ->> 'en_tramite')::bigint = 0 and (t_meta('mh') ->> 'pct')::numeric = 20.1
            and (t_meta('mh') -> 'cuotas' ->> 'pagadas')::int = 2 and t_meta('mh') -> 'proxima' = 'null'::jsonb,
            'M7 al aprobarse el pago, el avance sube en el capital de la cuota');
-- un pago anulado deja de contar
insert into t_ids select 'an2', solicitar_anulacion('movimiento', t_id('pc2'), 'Pago duplicado de prueba');
select t_as(:A); select resolver_anulacion(t_id('an2'), true); select t_as(:T);
select t_ok((t_meta('mh') ->> 'avance')::bigint = 100000 and (t_meta('mh') ->> 'pct')::numeric = 10.0 and (t_meta('mh') -> 'cuotas' ->> 'pagadas')::int = 1,
            'M8 un pago anulado deja de contar en el avance');

-- ===== deuda sin calendario: cuentan los abonos directos =====
insert into t_ids select 'pre', guardar_obligacion('prestamo', 'Préstamo interno', 'Hermano Ejemplo', null, 'Acuerdo de directorio', 1, 300000, '2026-12-01', null);
insert into t_ids select 'mp', guardar_meta(null, 'Devolver el préstamo interno', 'deuda', t_id('pre'), p_mostrar => 'porcentaje', p_visible => 'miembros');
select t_ok((t_meta('mp') ->> 'avance')::bigint = 0 and (t_meta('mp') ->> 'pct')::numeric = 0 and t_meta('mp') -> 'cuotas' = 'null'::jsonb, 'M9 una deuda sin pagos parte en cero');
insert into t_ids select 'ab1', registrar_movimiento('egreso', 1, 100000, current_date, 1, 'Abono 1 préstamo interno', (select id from categorias where clave = 'abono_prestamo'),
  'efectivo', t_id('E'), p_obligacion => t_id('pre'));
select t_as(:A); select aprobar_movimiento(t_id('ab1'), true); select t_as(:T);
select t_ok((t_meta('mp') ->> 'avance')::bigint = 100000 and (t_meta('mp') ->> 'pct')::numeric = 33.3 and (t_meta('mp') ->> 'falta')::bigint = 200000,
            'M9 un abono directo suma entero y el porcentaje se trunca a un decimal');
insert into t_ids select 'ab2', registrar_movimiento('egreso', 1, 199900, current_date, 1, 'Abono 2 préstamo interno', (select id from categorias where clave = 'abono_prestamo'),
  'efectivo', t_id('E'), p_obligacion => t_id('pre'));
select t_as(:A); select aprobar_movimiento(t_id('ab2'), true); select t_as(:T);
select t_ok((t_meta('mp') ->> 'pct')::numeric = 99.9 and not (t_meta('mp') ->> 'cumplida')::boolean, 'M10 con 99,97 % pagado no se muestra 100 %: falta por pagar');
insert into t_ids select 'ab3', registrar_movimiento('egreso', 1, 100, current_date, 1, 'Abono 3 préstamo interno', (select id from categorias where clave = 'abono_prestamo'),
  'efectivo', t_id('E'), p_obligacion => t_id('pre'));
select t_as(:A); select aprobar_movimiento(t_id('ab3'), true); select t_as(:T);
select t_ok((t_meta('mp') ->> 'pct')::numeric = 100 and (t_meta('mp') ->> 'cumplida')::boolean and (t_meta('mp') ->> 'falta')::bigint = 0, 'M10 al pagar todo, la meta queda cumplida en 100 %');

-- ===== meta de recaudación: ingresos vigentes del fondo desde la fecha de inicio =====
insert into t_ids select 'mr', guardar_meta(null, 'Juntar para el techo', 'recaudacion', null, 2, 5000000, date '2026-10-01', null, 'monto', 'publico');
select t_ok((t_meta('mr') ->> 'total')::bigint = 5000000
            and (t_meta('mr') ->> 'avance')::bigint = (select coalesce(sum(monto), 0) from movimientos where fondo_id = 2 and tipo = 'ingreso' and estado = 'vigente' and fecha >= date '2026-10-01')
            and (t_meta('mr') ->> 'avance')::bigint > 0, 'M11 lo recaudado es la suma de los ingresos vigentes del fondo desde la fecha de inicio');
select guardar_meta(t_id('mr'), 'Juntar para el techo', null, null, null, 5000000, current_date + 1, null, 'monto', 'publico');
select t_ok((t_meta('mr') ->> 'avance')::bigint = 0 and (t_meta('mr') ->> 'pct')::numeric = 0, 'M11 los ingresos anteriores a la fecha de inicio no cuentan');
select guardar_meta(t_id('mr'), 'Juntar para el techo', 'deuda', t_id('hip'), 1, 5000000, date '2026-10-01', null, 'monto', 'publico');
select t_ok((select tipo = 'recaudacion' and fondo_id = 2 and obligacion_id is null from metas where id = t_id('mr')), 'M12 al editar una meta no cambia su tipo ni el fondo que mide');

-- ===== quién ve qué =====
select t_ok((select count(*) = 3 from jsonb_array_elements(avance_metas() -> 'metas')), 'M13 tesorería ve todas las metas');
select t_as(:P);
select t_ok((select array_agg(x ->> 'nombre' order by x ->> 'nombre') = array['Devolver el préstamo interno','Juntar para el techo']
               from jsonb_array_elements(avance_metas() -> 'metas') x), 'M13 un miembro ve las metas publicadas para miembros o para todos, no las de tesorería');
select t_ok(not (t_meta('mp') ? 'total') and not (t_meta('mp') ? 'avance') and not (t_meta('mp') ? 'falta') and (t_meta('mp') ->> 'pct')::numeric = 100,
            'M14 una meta «solo porcentaje» no entrega montos a quien no es de tesorería');
select t_ok((t_meta('mr') ? 'total') and not (t_meta('mr') ? 'pagado_en_dinero') and not (t_meta('mr') ? 'notas') and not (t_meta('mr') ? 'visible'),
            'M14 una meta con montos los entrega, sin el detalle interno de tesorería');
select t_ok((select count(*) = 0 from metas), 'M15 un miembro no lee la tabla de metas: solo recibe lo publicado');
select t_fail($q$select _avance_meta(m, true, true) from metas m$q$, 'M15 el cálculo interno no se puede llamar desde la app');
select t_as(:Z);
select t_fail($q$select avance_metas()$q$, 'M15 un usuario sin ficha no ve metas');
reset role; set role anon;
select t_fail($q$select avance_metas()$q$, 'M16 sin sesión no se pueden pedir las metas internas');
select t_ok((select array_agg(x ->> 'nombre') = array['Juntar para el techo'] from jsonb_array_elements(metas_publicas() -> 'metas') x)
            and metas_publicas() ->> 'iglesia' = 'Iglesia Ejemplo', 'M16 sin sesión solo se ven las metas públicas');
select t_ok((select bool_and(not (x ? 'visible') and not (x ? 'notas') and not (x ? 'pagado_en_dinero') and not (x ? 'obligacion_id'))
               from jsonb_array_elements(metas_publicas() -> 'metas') x), 'M16 la página pública no lleva el detalle interno');
reset role; set role authenticated;
select t_as(:T);
select guardar_meta(t_id('mr'), 'Juntar para el techo', null, null, null, 5000000, date '2026-10-01', null, 'porcentaje', 'publico');
reset role; set role anon;
select t_ok((select bool_and(not (x ? 'total') and not (x ? 'avance') and (x ? 'pct')) from jsonb_array_elements(metas_publicas() -> 'metas') x),
            'M16 una meta pública «solo porcentaje» no publica montos');
reset role; set role authenticated;
select t_as(:T);

-- ===== archivar en vez de borrar =====
select guardar_meta(t_id('mh'), 'Pagar la hipoteca del templo', p_activa => false);
select t_ok((select not activa from metas where id = t_id('mh')), 'M17 una meta se archiva; no se borra');
insert into t_ids select 'mh2', guardar_meta(null, 'Hipoteca: plan 2027', 'deuda', t_id('hip'));
select t_ok(t_id('mh2') is not null, 'M17 con la anterior archivada, la deuda puede tener una meta nueva');
select t_fail($q$select guardar_meta(t_id('mh'), 'Pagar la hipoteca del templo', p_activa => true)$q$, 'M17 no se reactiva una meta si la deuda ya tiene otra activa');
reset role;
select t_fail($q$delete from metas$q$, 'M18 nadie borra metas');
set role authenticated;
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'M19 la bitácora sigue íntegra después de estas pruebas');

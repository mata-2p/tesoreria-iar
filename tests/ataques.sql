-- Intentos de ataque (diciembre 2026). Corre después de las demás pruebas, sobre la misma base.
-- Cada línea "ok" es un ataque que la base rechazó. "FAIL" indica que uno pasó. Todos los nombres son ficticios.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set T '''11111111-1111-1111-1111-111111111111'',''tesorero@ejemplo.cl'''
\set P '''88888888-8888-8888-8888-888888888888'',''aportante@ejemplo.cl'''
\set R '''77777777-7777-7777-7777-777777777777'',''revisora@ejemplo.cl'''
\set X '''99999999-9999-4999-8999-999999999999'',''intruso@ejemplo.cl'''

-- 1. Alguien con sesión que no está en Personas (por ejemplo, un usuario creado por error en Supabase)
set role authenticated;
select t_as(:X);
select t_ok((select count(*) from personas) = 0, 'A1 un usuario que no está en Personas no ve ninguna persona');
select t_ok((select count(*) from movimientos) = 0 and (select count(*) from recibos) = 0 and (select count(*) from bitacora) = 0
        and (select count(*) from consentimientos) = 0, 'A2 tampoco ve movimientos, recibos, bitácora ni avisos de datos');
select t_fail($q$select guardar_config('Iglesia del intruso', null, null, 7, 0, false, 10, null)$q$, 'A3 no puede cambiar la configuración');
select t_fail($q$select inicializar('Intruso')$q$, 'A4 no puede volver a inicializar la tesorería para hacerse administrador');
select t_fail($q$select asignar_roles((select id from personas limit 1), array['admin'], null)$q$, 'A5 no puede asignar roles');
select t_fail($q$select cerrar_mes('2026-11')$q$, 'A6 no puede cerrar un mes');
select t_fail($q$select verificar_integridad()$q$, 'A7 no puede leer la revisión de integridad');
select t_ok(vincular_usuario() is null, 'A8 su usuario no queda vinculado a ninguna persona');
select t_fail($q$update personas set roles = array['admin'] where true$q$, 'A9 no puede escribir directo en Personas');
select t_fail($q$insert into movimientos (tipo, monto) values ('ingreso', 1)$q$, 'A10 no puede insertar movimientos directo');
select t_fail($q$delete from bitacora where true$q$, 'A11 no puede borrar la bitácora');

-- 2. Un aportante que intenta ver o hacer más de lo suyo
reset role;
select id as otra from personas where email = 'tesorero@ejemplo.cl' \gset
set role authenticated;
select t_as(:P);
select t_ok((select count(*) from recibos where persona_id is distinct from mi_persona()) = 0, 'A12 un aportante no ve recibos de otras personas');
select t_ok((select count(*) from personas where id is distinct from mi_persona()) = 0, 'A13 un aportante no ve los datos de otras personas');
select t_ok((select count(*) from bitacora) = 0, 'A14 un aportante no ve la bitácora');
select t_fail($q$select asignar_roles(mi_persona(), array['admin','tesorero'], null)$q$, 'A15 un aportante no puede darse roles');
select t_fail(format('select estado_cuenta(%L)', :'otra'), 'A16 un aportante no puede pedir el estado de cuenta de otra persona');
select t_fail($q$update recibos set monto = 1 where true$q$, 'A17 un aportante no puede cambiar recibos');

-- 3. El tesorero no puede saltarse las funciones y tocar las tablas
select t_as(:T);
select t_fail($q$update movimientos set monto = 1 where true$q$, 'A18 ni el tesorero puede cambiar un movimiento directo en la tabla');
select t_fail($q$delete from recibos where true$q$, 'A19 ni el tesorero puede borrar recibos');
select t_fail($q$update bitacora set datos = '{}' where true$q$, 'A20 ni el tesorero puede reescribir la bitácora');
select t_fail($q$truncate bitacora$q$, 'A21 ni el tesorero puede vaciar la bitácora');
select t_fail($q$update config set exigir_2fa = false where true$q$, 'A22 ni el tesorero puede cambiar la configuración directo en la tabla');

-- 4. Sin sesión
reset role; set role anon;
select set_config('request.jwt.claims', '', false);
select t_fail($q$select * from recibos$q$, 'A23 sin sesión no se pueden leer recibos');
select t_fail($q$select * from personas$q$, 'A24 sin sesión no se pueden leer personas');
select t_fail($q$select registrar_sesion()$q$, 'A25 sin sesión no se puede llamar una función interna');
select t_ok(verificar_recibo('ZZZZZZZZZZZZ') is null, 'A26 un código de recibo inventado no devuelve nada');
select t_ok(verificar_recibo($q$' or 1=1 --$q$) is null, 'A27 un código de recibo con una inyección de SQL no devuelve nada');
select t_ok((confirmar_entrega_enlace(repeat('a', 36)) ->> 'ok') = 'false', 'A28 un enlace de entrega inventado se rechaza');
select t_ok(resumen_publico()::text !~* 'email|telefono|"rut"' and metas_publicas()::text !~* 'email|telefono|"rut"', 'A29 lo público no trae correos, teléfonos ni RUT');

-- 5. Después de todos los intentos, nada cambió
reset role; set role authenticated;
select t_as(:R);
select t_ok(not exists (select 1 from verificar_integridad()), 'A30 la bitácora sigue íntegra después de los intentos');
reset role;

-- Pruebas de aceptación del documento de requerimientos (1 a 12) y reglas de control.
-- Cada línea "ok" es una regla que la base de datos hizo cumplir. "FAIL" indica una regla rota.
-- La prueba 9 (sumar la exportación) y la 13 (restaurar el respaldo) las hace tests/correr.sh.
-- Todos los nombres y correos son ficticios.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
create or replace function public.t_fail(q text, label text) returns text language plpgsql as $f$
begin execute q; return 'FAIL (no dio error): '||label; exception when others then return 'ok   '||label||' -> '||sqlerrm; end $f$;
create or replace function public.t_ok(cond boolean, label text) returns text language sql as $f$
select case when coalesce(cond, false) then 'ok   '||label else 'FAIL '||label end $f$;
create or replace function public.t_as(uid text, email text, aal text default 'aal1') returns void language sql as $f$
select set_config('request.jwt.claims', json_build_object('sub',uid,'email',email,'aal',aal)::text, false) $f$;
grant execute on function public.t_fail(text,text), public.t_ok(boolean,text), public.t_as(text,text,text) to authenticated;
create table public.t_ids (k text primary key, id uuid);
grant all on public.t_ids to authenticated;
create or replace function public.t_id(key text) returns uuid language sql as $f$ select id from public.t_ids where k = key $f$;
grant execute on function public.t_id(text) to authenticated;
-- usuarios ficticios
\set T '''11111111-1111-1111-1111-111111111111'',''tesorero@ejemplo.cl'''
\set A '''22222222-2222-2222-2222-222222222222'',''presidente@ejemplo.cl'''
\set B '''33333333-3333-3333-3333-333333333333'',''director@ejemplo.cl'''
\set C '''44444444-4444-4444-4444-444444444444'',''contadora@ejemplo.cl'''
\set D '''55555555-5555-5555-5555-555555555555'',''contador@ejemplo.cl'''
\set R '''66666666-6666-6666-6666-666666666666'',''receptora@ejemplo.cl'''
\set V '''77777777-7777-7777-7777-777777777777'',''revisora@ejemplo.cl'''
\set P '''88888888-8888-8888-8888-888888888888'',''aportante@ejemplo.cl'''
\set S '''99999999-9999-9999-9999-999999999999'',''secretario@ejemplo.cl'''
\set X '''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'',''pastor@ejemplo.cl'''
set role authenticated;

-- ===== puesta en marcha =====
-- S4: el primer usuario (aquí, la revisora) queda como administrador y revisor, sin tesorero
select t_as(:V);
select t_ok(inicializar('Revisora Ejemplo') is not null, 'inicializa el primer usuario');
select t_ok((select roles = '{admin,revisor}' from personas where email = 'revisora@ejemplo.cl'), 'S4 el primer usuario queda como administrador y revisor, sin tesorero');
select t_fail($q$select inicializar('Otro')$q$, 'segunda inicialización');
select guardar_config('Iglesia Ejemplo', null, '2026-10-01', 7, 0, false, 10, 'https://tesoreria.ejemplo.cl');
select t_fail($q$insert into movimientos(folio,fondo_id,tipo,monto,fecha,medio,glosa,estado,created_by) values (999,1,'ingreso',1,current_date,'efectivo','xxx','vigente',mi_persona())$q$, 'la app no escribe tablas directamente');
-- Una persona sin consentimiento ya no se rechaza: queda pendiente (diciembre 2026). Sus reglas están en tests/consentimiento.sql (K18 a K23).
insert into t_ids select 'V', mi_persona();
insert into t_ids select 'T', guardar_persona(null,'Tesorero Ejemplo','persona','tesorero@ejemplo.cl',null,null,'Tesorero',true,false,null,true);
insert into t_ids select 'A', guardar_persona(null,'Presidente Ejemplo','persona','presidente@ejemplo.cl',null,null,'Presidente',true,false,null,true);
insert into t_ids select 'W', guardar_persona(null,'Esposa del Presidente','persona',null,null,null,null,false,true,t_id('A'),true);
insert into t_ids select 'B', guardar_persona(null,'Director Ejemplo','persona','director@ejemplo.cl',null,null,'Director',true,false,null,true);
insert into t_ids select 'C', guardar_persona(null,'Contadora Ejemplo','persona','contadora@ejemplo.cl',null,null,null,false,false,null,true);
insert into t_ids select 'D', guardar_persona(null,'Contador Ejemplo','persona','contador@ejemplo.cl',null,null,null,false,false,null,true);
insert into t_ids select 'R', guardar_persona(null,'Receptora Ejemplo','persona','receptora@ejemplo.cl',null,null,'Directora',true,false,null,true);
insert into t_ids select 'P', guardar_persona(null,'Aportante Ejemplo','persona','aportante@ejemplo.cl',null,null,null,false,false,null,true,current_date,'Formulario firmado');
insert into t_ids select 'P2', guardar_persona(null,'Otra Aportante','persona',null,null,null,null,false,false,null,true);
insert into t_ids select 'S', guardar_persona(null,'Secretario Ejemplo','persona','secretario@ejemplo.cl',null,null,'Secretario',true,false,null,true);
insert into t_ids select 'X', guardar_persona(null,'Pastor Ejemplo','persona','pastor@ejemplo.cl',null,null,'Pastor',false,false,null,true);
insert into t_ids select 'E', guardar_persona(null,'Compañía de Luz','entidad');
select asignar_roles(t_id('A'), '{aprobador}');
select asignar_roles(t_id('B'), '{aprobador}', 500000);
select asignar_roles(t_id('C'), '{contador}');
select asignar_roles(t_id('D'), '{contador}');
select asignar_roles(t_id('R'), '{receptor}');
select asignar_roles(t_id('P'), '{aportante}');
select asignar_roles(t_id('S'), '{secretario,aprobador,contador}');
select asignar_roles(t_id('X'), '{aportante}');
-- el tesorero también es aprobador solo mientras se prueba que no cierra la carga que él mismo importó
select asignar_roles(t_id('T'), '{admin,tesorero,contador,aprobador}', 0);
select t_fail($q$select asignar_roles(t_id('V'), '{admin,revisor,tesorero}')$q$, 'S3 nadie se agrega roles a sí mismo');
select t_fail($q$select asignar_roles(t_id('V'), '{admin,revisor,aprobador}', 1000000)$q$, 'S3 nadie se da el rol de aprobador a sí mismo');
select t_as(:T); select vincular_usuario();
select t_fail($q$select asignar_roles(t_id('T'), '{admin,tesorero,contador,aprobador}', 9000000)$q$, 'S3 nadie sube su propio tope de aprobación');
select t_fail($q$select asignar_roles(t_id('A'), '{aprobador,superusuario}')$q$, 'rol desconocido');
select guardar_custodia(null,'Caja tesorería','caja',null,null);
select guardar_custodia(null,'Cuenta personal del tesorero','cuenta_personal',null,null);
-- ===== carga inicial =====
select t_ok(cargar_apertura(1, 1, 300000, '2026-08-31') is not null, 'saldo de apertura por fondo y custodia');
select t_ok(cargar_apertura(2, 2, 1500000, '2026-09-30') is not null, 'saldo de apertura del fondo del templo');
select t_ok((revisar_historia('[{"fecha":"2026-09-14","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":50000,"custodia":"Caja tesorería"},
                                {"fecha":"2026-09-20","fondo":"General","tipo":"egreso","categoria":"Ofrenda del culto","monto":1},
                                {"fecha":"2026-09-21","fondo":"Fondo inexistente","tipo":"ingreso","categoria":"Ofrenda del culto","monto":1}]') ->> 'total_errores')::int = 2,
        'D10 la revisión previa encuentra las filas con error sin escribir nada');
select t_ok((select count(*) = 0 from movimientos where origen = 'importado'), 'D10 revisar el archivo no escribe');
select t_ok((select (r -> 'fondos' -> 0 ->> 'neto')::bigint = 30000 and (r ->> 'nuevas')::int = 2 and (r ->> 'repetidas')::int = 1
             from revisar_historia('[{"fecha":"2026-09-14","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":50000},
                                     {"fecha":"2026-09-15","fondo":"General","tipo":"egreso","categoria":"Aseo","monto":20000},
                                     {"fecha":"2026-09-14","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":50000}]') r),
        'D10 la revisión previa da totales por fondo y cuenta las filas repetidas');
select t_fail($q$select importar_historia('[{"fecha":"2026-09-12","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":7000},
                                            {"fecha":"2026-09-13","fondo":"General","tipo":"ingreso","categoria":"Categoría que no existe","monto":7000}]')$q$,
        'S10 un archivo con una fila mala no se importa');
select t_ok((select count(*) = 0 from movimientos where origen = 'importado'), 'S10 la importación es todo o nada');
select ultimo as folio_antes from folios where serie = 'movimiento' \gset
select t_ok(importar_historia('[{"fecha":"2026-09-14","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":50000,"glosa":"Ofrenda histórica","custodia":"Caja tesorería","folio_original":"OF-1"}]') = 1, 'importa historia anterior al inicio');
select t_ok(importar_historia('[{"fecha":"2026-09-14","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":50000,"glosa":"Ofrenda histórica","custodia":"Caja tesorería","folio_original":"OF-1"}]') = 0, 'reimportar la misma historia no duplica');
select t_ok((select ultimo = :folio_antes + 1 from folios where serie = 'movimiento'), 'S1 reimportar no consume folios ni deja huecos');
select t_fail($q$select importar_historia('[{"fecha":"2026-10-05","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":1}]')$q$, 'historia con fecha posterior al inicio');
select t_fail($q$select cargar_apertura(1, 1, 355000, '2026-09-30')$q$, 'S2 saldo de apertura al corte sobre la historia del mismo fondo');
select t_fail($q$select importar_historia('[{"fecha":"2026-09-15","fondo":"Compra del templo","tipo":"ingreso","categoria":"Cuota del templo","monto":1000}]')$q$, 'S2 historia anterior al saldo de apertura de su fondo');
select t_fail($q$select guardar_config('Iglesia Ejemplo', null, '2026-09-01', 7, 0, false, 10, 'https://tesoreria.ejemplo.cl')$q$, 'la fecha de inicio no puede quedar antes de la historia cargada');
select t_fail($q$update movimientos set monto = 1 where origen = 'importado'$q$, 'historia importada sin edición');
select t_fail($q$select cerrar_historia()$q$, 'S3 quien importó la historia no la cierra');
select asignar_roles(t_id('T'), '{admin,tesorero,contador}');
select t_ok((select roles = '{admin,tesorero,contador}' from personas where id = t_id('T')), 'S3 cada uno sí puede quitarse roles');
select t_as(:V);
select asignar_roles(t_id('V'), '{revisor}');
select t_as(:T);
select t_fail($q$select asignar_roles(t_id('T'), '{tesorero,contador}')$q$, 'debe quedar un administrador');
select t_fail($q$select asignar_roles(t_id('T'), '{admin,contador}')$q$, 'debe quedar un tesorero');
select t_as(:A); select vincular_usuario(); select cerrar_historia();
select t_as(:T);
select t_fail($q$select cargar_apertura(1, 1, 1, '2026-09-30')$q$, 'carga histórica cerrada');
-- todos vinculan su usuario
select t_as(:B); select vincular_usuario(); select t_as(:C); select vincular_usuario(); select t_as(:D); select vincular_usuario();
select t_as(:R); select vincular_usuario(); select t_as(:V); select vincular_usuario(); select t_as(:P); select vincular_usuario();
select t_as(:S); select vincular_usuario(); select t_as(:X); select vincular_usuario();
select t_as(:T); select registrar_sesion();
select t_ok(exists (select 1 from bitacora where accion = 'LOGIN'), 'A1 inicio de sesión queda en la bitácora');
select t_ok(exists (select 1 from bitacora where tabla = 'personas' and accion = 'UPDATE' and datos ? 'roles'), 'A1 cambio de permisos queda con valor anterior y nuevo');

-- ===== octubre: se registra y se cierra =====
insert into t_ids select 'oct1', registrar_movimiento('egreso', 1, 25000, '2026-10-12', 1, 'Aseo octubre', (select id from categorias where nombre='Aseo'), 'efectivo', t_id('E'));
reset role; insert into storage.objects(bucket_id,name) values ('respaldos','movimiento/'||t_id('oct1')||'/boleta.jpg'); set role authenticated;
select adjuntar('movimiento', t_id('oct1'), 'movimiento/'||t_id('oct1')||'/boleta.jpg', 'boleta.jpg', 'image/jpeg', 1000, repeat('a',64), 'boleta', '123', 'Ferretería', '2026-10-12');
select t_as(:A);
select aprobar_movimiento(t_id('oct1'), true);
select t_ok((select estado = 'vigente' and aprobado_por = t_id('A') from movimientos where id = t_id('oct1')), 'aprobador aprueba egreso de otra persona');
select t_as(:T);
select t_fail($q$select preparar_cierre('2026-11')$q$, 'no se cierra noviembre antes que octubre');
select t_ok(preparar_cierre('2026-10') ? 'sello', 'tesorero prepara el cierre de octubre');
select t_fail($q$select cerrar_mes('2026-10')$q$, 'tesorero no cierra el mes solo');
select t_as(:A);
select t_ok(length(cerrar_mes('2026-10')) = 64, 'aprobador cierra octubre y queda el sello');
select t_ok((verificar_sello('2026-10') ->> 'coincide')::boolean, 'A3 el sello recalculado coincide');

-- ===== Prueba 2: mes cerrado =====
select t_as(:T);
select folio as folio_antes from movimientos order by folio desc limit 1 \gset
select t_fail($q$select registrar_movimiento('egreso', 1, 5000, '2026-10-20', 1, 'Gasto tardío', (select id from categorias where nombre='Aseo'))$q$, 'P2 registrar en mes cerrado');
select t_fail($q$select solicitar_anulacion('movimiento', t_id('oct1'), 'Error de digitación')$q$, 'P2 anular en mes cerrado');
select t_fail($q$select registrar_movimiento('ajuste', 1, 5000, '2026-10-31', 1, 'Ajuste con fecha cerrada', null, 'efectivo', null, null, null, null, -1, t_id('oct1'))$q$, 'P2 ajuste fechado en mes cerrado');
insert into t_ids select 'aj', registrar_movimiento('ajuste', 1, 5000, current_date, 1, 'Ajuste: la boleta de aseo era por 30.000', null, 'efectivo', null, null, null, null, -1, t_id('oct1'));
select t_ok((select corrige_id = t_id('oct1') and estado = 'por_aprobar' from movimientos where id = t_id('aj')), 'P2 se acepta el ajuste con fecha del mes abierto, apunta al original y requiere aprobación');
select t_ok((select folio from movimientos where id = t_id('aj')) = :folio_antes + 1, 'A4 los intentos rechazados no dejan huecos en el folio');
reset role;
select t_fail($q$update cierres set sello = 'x' where periodo = '2026-10'$q$, 'P2 un cierre no cambia ni para el dueño de la base');
set role authenticated;

-- ===== Prueba 1: cambiar el monto de un movimiento =====
insert into t_ids select 'm1', registrar_movimiento('egreso', 1, 18000, current_date, 1, 'Plan telefónico diciembre', (select id from categorias where nombre='Plan telefónico'), 'transferencia', t_id('E'));
select t_fail($q$update movimientos set monto = 1 where id = t_id('m1')$q$, 'P1 la app no puede cambiar el monto');
reset role;
select t_fail($q$update movimientos set monto = 1 where id = t_id('m1')$q$, 'P1 ni el dueño de la base cambia el monto con el sistema activo');
set role authenticated;
select t_fail($q$select solicitar_anulacion('movimiento', t_id('m1'), 'x')$q$, 'A5 anular sin motivo');
insert into t_ids select 'an1', solicitar_anulacion('movimiento', t_id('m1'), 'El monto correcto es 19.990');
select t_fail($q$select resolver_anulacion(t_id('an1'), true)$q$, 'A5 quien pide la anulación no la aprueba (no es aprobador)');
select t_as(:A); select resolver_anulacion(t_id('an1'), true);
select t_as(:T);
insert into t_ids select 'm1b', registrar_movimiento('egreso', 1, 19990, current_date, 1, 'Plan telefónico diciembre (corregido)', (select id from categorias where nombre='Plan telefónico'), 'transferencia', t_id('E'), null, null, null, null, t_id('m1'));
select t_ok((select estado from movimientos where id = t_id('m1')) = 'anulado' and (select corrige_id from movimientos where id = t_id('m1b')) = t_id('m1'), 'P1 se anula y se registra de nuevo apuntando al original');
select t_ok((select count(*) from bitacora where registro = t_id('m1')::text and tabla = 'movimientos') = 2 and exists (select 1 from bitacora where registro = t_id('m1b')::text), 'P1 ambos pasos quedan en la bitácora');

-- ===== Prueba 3: registrar y aprobar el mismo egreso =====
select t_as(:S);
insert into t_ids select 'rad', registrar_movimiento('egreso', 3, 80000, current_date, 1, 'Pago mensual a la radio', (select id from categorias where nombre='Pago a la radio'), 'transferencia', t_id('E'));
select t_fail($q$select aprobar_movimiento(t_id('rad'), true)$q$, 'P3 el mismo usuario registra y aprueba');
select t_fail($q$select registrar_movimiento('egreso', 1, 1000, current_date, 1, 'Secretario en fondo general', (select id from categorias where nombre='Aseo'))$q$, 'secretario solo registra el fondo radial');
select t_as(:B); select aprobar_movimiento(t_id('rad'), true);

-- ===== Prueba 4: pago al propio aprobador o a un familiar =====
select t_as(:T);
select t_fail($q$select registrar_movimiento('egreso', 1, 40000, current_date, 1, 'Reembolso de materiales', (select id from categorias where nombre='Reembolsos'), 'efectivo', t_id('A'))$q$, 'P4 pago a integrante del directorio sin acuerdo');
select t_as(:S); insert into t_ids select 'acu', registrar_acuerdo('2026-11-02', 'directorio', 'Acta 11/2026', 'Reembolsos a directores con boleta y entregas de ofrenda pastoral');
select t_as(:T);
insert into t_ids select 'pA', registrar_movimiento('egreso', 1, 40000, current_date, 1, 'Reembolso de materiales', (select id from categorias where nombre='Reembolsos'), 'efectivo', t_id('A'), t_id('acu'));
insert into t_ids select 'pW', registrar_movimiento('egreso', 1, 30000, current_date, 1, 'Reembolso de flores', (select id from categorias where nombre='Reembolsos'), 'efectivo', t_id('W'), t_id('acu'));
select t_as(:A);
select t_fail($q$select aprobar_movimiento(t_id('pA'), true)$q$, 'P4 aprobar un pago a sí mismo');
select t_fail($q$select aprobar_movimiento(t_id('pW'), true)$q$, 'P4 aprobar un pago a un familiar');
select t_as(:B); select aprobar_movimiento(t_id('pA'), true); select aprobar_movimiento(t_id('pW'), true);
select t_ok((select count(*) from movimientos where id in (t_id('pA'), t_id('pW')) and estado = 'vigente' and aprobado_por = t_id('B')) = 2, 'P4 otro aprobador lo aprueba con el acuerdo');
select t_as(:T);
insert into t_ids select 'grande', registrar_movimiento('egreso', 1, 900000, current_date, 1, 'Reparación del techo', (select id from categorias where nombre='Audio y mantención'), 'transferencia', t_id('E'));
select t_as(:B);
select t_fail($q$select aprobar_movimiento(t_id('grande'), true)$q$, 'tope de aprobación del aprobador');
select t_fail($q$select aprobar_movimiento(t_id('grande'), false)$q$, 'rechazar sin motivo');
select aprobar_movimiento(t_id('grande'), false, 'Falta segunda cotización');

-- ===== Conteo de ofrenda, pruebas 7 y 8 =====
select t_as(:C);
insert into t_ids select 'c1', crear_conteo(current_date, 'Culto de domingo', true, 120000, 35000);
select t_fail($q$select confirmar_conteo(t_id('c1'), 120000, 35000)$q$, 'el mismo contador no confirma su conteo');
select t_fail($q$select crear_conteo(current_date, 'culto de domingo', true, 1000, 0)$q$, 'un registro por culto');
select t_ok((select efectivo = 120000 from conteos where id = t_id('c1')), 'S8 quien registró el conteo ve sus montos');
select t_as(:T);
select t_fail($q$select recibir_conteo(t_id('c1'), 1, 2)$q$, 'tesorero no recibe sin dos confirmaciones');
select t_ok((select count(*) from conteos where id = t_id('c1')) = 0, 'S8 el tesorero (también contador) no lee los montos de un conteo por confirmar');
select t_ok((select count(*) from bitacora where tabla = 'conteos' and registro = t_id('c1')::text) = 0, 'S8 ni en la bitácora');
select t_ok((select monto is null from pendientes(to_char(current_date,'YYYY-MM')) where id = t_id('c1')), 'S8 ni en los pendientes del cierre');
select t_as(:D);
select t_ok((select count(*) from conteos where id = t_id('c1')) = 0, 'S8 el segundo contador no lee el primer conteo en la base');
select t_ok((select count(*) = 1 and bool_and(reunion = 'Culto de domingo') from conteos_por_confirmar() where id = t_id('c1')), 'S8 el segundo contador ve el conteo pendiente, sin montos');
select t_fail($q$select confirmar_conteo(t_id('c1'), 119000, 35000)$q$, 'el segundo conteo debe coincidir');
select confirmar_conteo(t_id('c1'), 120000, 35000);
select t_fail($q$update conteos set efectivo = 1 where id = t_id('c1')$q$, 'un conteo confirmado no cambia');
select t_as(:T);
select recibir_conteo(t_id('c1'), 1, 2);
insert into t_ids select 'g1', registrar_movimiento('egreso', 1, 15000, current_date, 1, 'Pan y jugo para la santa cena', (select id from categorias where nombre='Santa cena'), 'efectivo', t_id('E'), null, null, null, null, null, null, null, t_id('c1'));
select t_ok((select count(*) = 2 and sum(monto) = 155000 from movimientos where conteo_id = t_id('c1') and tipo = 'ingreso')
        and (select monto = 15000 from movimientos where id = t_id('g1')), 'P8 la ofrenda completa entra como ingreso y el gasto del día va aparte');
select t_ok((select count(*) from pendientes(to_char(current_date,'YYYY-MM')) where entidad='movimiento' and id in (select id from movimientos where conteo_id = t_id('c1') and medio='transferencia')) = 1, 'transferencias del conteo sin comprobante quedan pendientes');
select t_as(:C);
insert into t_ids select 'c0', crear_conteo(current_date, 'Culto de oración', false, 0, 0);
select t_ok((select estado = 'por_confirmar' and efectivo + transferencias = 0 from conteos where id = t_id('c0')), 'un registro por culto también cuando no hubo ofrenda');
insert into t_ids select 'c7', crear_conteo(current_date - 21, 'Culto de jóvenes', true, 42000, 0);
select t_as(:D); select confirmar_conteo(t_id('c7'), 42000, 0);
select t_as(:T); select recibir_conteo(t_id('c7'), 1);
select t_ok((select tardio and registrado_at::date = current_date and fecha = current_date - 21 from conteos where id = t_id('c7'))
        and (select bool_and(tardio) from movimientos where conteo_id = t_id('c7')), 'P7 ofrenda de hace tres semanas: dos fechas y marca de registro tardío');

-- ===== Entrega con destinatario =====
select t_as(:C);
insert into t_ids select 'cp', crear_conteo(current_date - 1, 'Culto de domingo', true, 60000, 0, 'pastoral', t_id('X'));
select t_as(:S); select confirmar_conteo(t_id('cp'), 60000, 0);
select t_as(:T);
select t_fail($q$select recibir_conteo(t_id('cp'), 1)$q$, 'entrega pastoral sin acuerdo');
select recibir_conteo(t_id('cp'), 1, null, t_id('acu'));
select id as ent from movimientos where conteo_id = t_id('cp') and tipo = 'egreso' \gset
select t_ok((select entrega_estado = 'por_confirmar' and estado = 'vigente' and persona_id = t_id('X') from movimientos where id = :'ent'), 'la entrega queda por confirmar por quien recibe');
select t_fail($q$select confirmar_entrega('$q$||:'ent'||$q$', 'usuario')$q$, 'el tesorero no confirma por quien recibe');
select t_fail($q$select confirmar_entrega('$q$||:'ent'||$q$', 'firma')$q$, 'confirmar con firma exige la firma adjunta');
select t_as(:X);
select t_ok(jsonb_array_length(mis_entregas()) = 1, 'quien recibe ve su entrega pendiente aunque no vea el libro');
select confirmar_entrega(:'ent', 'usuario');
select t_as(:T);
select t_ok((select entrega_estado = 'confirmada' and entrega_via = 'usuario' from movimientos where id = :'ent'), 'quien recibe confirma con su usuario');
select t_as(:T);
insert into t_ids select 'inv', registrar_movimiento('egreso', 1, 50000, current_date, 1, 'Ofrenda al predicador invitado', (select id from categorias where clave='entrega_predicador'), 'efectivo', t_id('P2'), t_id('acu'));
select generar_enlace_entrega(t_id('inv')) as token \gset
reset role; set role anon;
select t_ok((confirmar_entrega_enlace(:'token') ->> 'ok')::boolean, 'confirmación por enlace al teléfono, sin cuenta');
select t_ok(not (confirmar_entrega_enlace(:'token') ->> 'ok')::boolean, 'el enlace sirve una sola vez');
select t_fail($q$select count(*) from movimientos$q$, 'anónimo no lee movimientos');
reset role; set role authenticated;

-- ===== Fondo del templo: compromisos y recibos, pruebas 6 y 12 =====
select t_as(:R);
insert into t_ids select 'cmp', guardar_compromiso(null, t_id('P'), 2, 50000, 'mensual', '2026-10-01');
insert into t_ids select 'cmp2', guardar_compromiso(null, t_id('P2'), 2, 30000, 'mensual', '2026-11-01');
select (registrar_recibo(t_id('P'), 'cuota', 50000, 'efectivo', 1, current_date, t_id('cmp'), '2026-10') ->> 'folio')::int as f1 \gset
select (registrar_recibo(t_id('P'), 'cuota', 50000, 'transferencia', 2, current_date, t_id('cmp'), '2026-11') ->> 'id') as r2 \gset
select (registrar_recibo(t_id('P2'), 'aporte', 20000, 'efectivo', 1) ->> 'folio')::int as f3 \gset
select t_ok(:f3 = :f1 + 2 and (select folio from recibos where id = :'r2') = :f1 + 1, 'P6 tres recibos con folios consecutivos');
select solicitar_anulacion('recibo', :'r2', 'Se emitió dos veces') as an2 \gset
select t_fail($q$select resolver_anulacion('$q$||:'an2'||$q$', true)$q$, 'receptor no anula un recibo sin aprobación');
select t_as(:A); select resolver_anulacion(:'an2', true);
select t_as(:R);
select t_ok((select estado from recibos where id = :'r2') = 'anulado' and (select count(*) from recibos where folio between :f1 and :f1 + 2) = 3
        and (select estado from movimientos where recibo_id = :'r2') = 'anulado', 'P6 el recibo anulado sigue visible y su ingreso queda anulado');
select t_fail($q$select registrar_recibo(t_id('E'), 'aporte', 1000, 'efectivo', 1)$q$, 'recibo a quien no dio consentimiento');
select t_fail($q$update recibos set monto = 1$q$, 'un recibo no se edita');
-- Prueba 12: el teléfono guarda el recibo sin conexión y lo reenvía dos veces al sincronizar
select registrar_recibo(t_id('P2'), 'cuota', 30000, 'efectivo', 1, current_date, t_id('cmp2'), '2026-11', null, 'bbbbbbbb-0000-4000-8000-000000000012', now() - interval '3 hours') as s1 \gset
select registrar_recibo(t_id('P2'), 'cuota', 30000, 'efectivo', 1, current_date, t_id('cmp2'), '2026-11', null, 'bbbbbbbb-0000-4000-8000-000000000012', now() - interval '3 hours') as s2 \gset
select t_ok((select count(*) from recibos where cliente_id = 'bbbbbbbb-0000-4000-8000-000000000012') = 1
        and (:'s1'::jsonb ->> 'folio') = (:'s2'::jsonb ->> 'folio') and (:'s2'::jsonb ->> 'repetido')::boolean
        and (select registrado_at > capturado_at + interval '2 hours' from recibos where cliente_id = 'bbbbbbbb-0000-4000-8000-000000000012'),
        'P12 sincronizar dos veces deja un solo recibo, con su folio y la hora real de registro');
select t_ok((select count(*) from movimientos where recibo_id is not null and persona_id is not null) = 0, 'el libro no muestra el nombre del aportante');
select codigo as cod1 from recibos where folio = :f1 \gset
reset role; set role anon;
select t_ok((verificar_recibo(:'cod1') ->> 'folio')::int = :f1, 'recibo verificable con su código, sin iniciar sesión');
select t_ok(not (verificar_recibo(:'cod1') ? 'persona'), 'la verificación no muestra datos de la persona');
reset role; set role authenticated;

-- ===== Prueba 11: entrar como aportante =====
select t_as(:P);
select t_ok((select count(*) from recibos) = 2 and (select count(*) from recibos where persona_id <> t_id('P')) = 0, 'P11 el aportante ve solo sus recibos');
select t_ok((select count(*) from movimientos) = 0 and (select count(*) from personas) = 1 and (select count(*) from compromisos) = 1, 'P11 no ve el libro ni a otras personas');
select t_ok((estado_cuenta() -> 'compromisos' -> 0 ->> 'pagado')::bigint = 50000, 'P11 ve su estado de cuenta');
select t_fail($q$select estado_cuenta(t_id('P2'))$q$, 'P11 no ve el estado de cuenta de otra persona');
select t_fail($q$select registrar_recibo(t_id('P'), 'aporte', 1000, 'efectivo', 1)$q$, 'aportante no emite recibos');
select t_as(:C);
select t_ok((select count(*) from recibos) = 0, 'un contador no ve los aportes individuales');
select t_ok((select count(*) from movimientos) = 0 and (select count(*) from v_movimientos) = 0 and (select count(*) from cierres) = 0,
            'S9 un contador no ve el libro');
select t_ok((select count(*) from personas) = 1 and (select count(*) from equipo()) >= 5 and not exists (select 1 from equipo() where nombre = 'Aportante Ejemplo'),
            'S9 un contador ve solo los nombres del equipo, sin correos ni aportantes');
select t_ok(saldo_custodia(1, current_date) = 0, 'S9 un contador no consulta saldos');
select t_fail($q$select * from pendientes(to_char(current_date,'YYYY-MM'))$q$, 'S9 un contador no ve los pendientes del cierre');
select t_ok((select count(*) from conteos) > 0, 'S9 un contador sí ve los conteos');
select t_as(:T);
select t_ok((select count(*) from movimientos) > 0 and (select count(*) from personas) > 5, 'S9 el tesorero sigue viendo el libro y las personas');
select t_as(:V);
select t_ok((select count(*) from recibos) > 0 and (select count(*) from bitacora) > 0, 'A10 la comisión revisora ve aportes y bitácora');
select t_fail($q$select registrar_movimiento('ingreso', 1, 1000, current_date, 1, 'Intento de revisora', (select id from categorias where clave='ofrenda_culto'))$q$, 'la comisión revisora no crea movimientos');

-- ===== Obligaciones =====
select t_as(:T);
-- Estatuto, art. 22: la hipoteca la autorizó la asamblea (tests/estatuto.sql prueba las deudas sin ese acuerdo).
insert into t_ids select 'asa', registrar_acuerdo('2026-09-27', 'asamblea', 'Asamblea 2/2026', 'Autoriza constituir hipoteca sobre el templo');
insert into t_ids select 'hip', guardar_obligacion('hipoteca', 'Hipoteca del templo', 'Banco Ejemplo', null, 'Escritura 2025', 2, 1000000, '2026-10-01', 5, p_acuerdo => t_id('asa'));
select t_ok(cargar_cuotas(t_id('hip'), '[{"numero":1,"vencimiento":"2026-12-05","monto":120000,"capital":100000},{"numero":2,"vencimiento":"2027-01-05","monto":120000,"capital":101000}]') = 2, 'calendario de cuotas cargado');
insert into t_ids select 'pc1', registrar_movimiento('egreso', 2, 120000, current_date, 2, 'Cuota 1 hipoteca', (select id from categorias where clave='cuota_hipoteca'), 'transferencia', t_id('E'), null, null, null, null, null, (select id from cuotas_obligacion where numero=1));
select t_as(:A); select aprobar_movimiento(t_id('pc1'), true); select t_as(:T);
reset role;   -- función interna: la app ya no puede llamarla directamente (tests/endurecimiento.sql lo comprueba)
select t_ok(_saldo_obligacion(t_id('hip')) = 900000, 'saldo de la deuda calculado desde los pagos');
set role authenticated;
select t_fail($q$update cuotas_obligacion set monto = 1$q$, 'el calendario no se edita');

-- ===== Custodia y arqueo =====
select t_ok(saldo_custodia(1, current_date) = (select sum(importe) from v_asientos where custodia_id = 1), 'A7 saldo de custodia = suma de movimientos');
insert into t_ids select 'arq', registrar_arqueo(current_date, 1, saldo_custodia(1, current_date) - 500, 'Faltan 500');
select t_ok((select diferencia from arqueos where id = t_id('arq')) = -500, 'el arqueo registra la diferencia con el saldo calculado');
select t_fail($q$select confirmar_arqueo(t_id('arq'))$q$, 'el arqueo lo confirma una segunda persona');
select t_as(:C);
select t_ok((select count(*) from arqueos) = 0 and (select count(*) = 1 from arqueos_por_confirmar() where id = t_id('arq') and contado >= 0),
            'S9 un contador ve el arqueo que puede confirmar, sin el saldo del sistema');
select t_as(:V); select confirmar_arqueo(t_id('arq')); select t_as(:T);
insert into t_ids select 'tr', registrar_movimiento('traspaso', 1, 50000, current_date, 1, 'Depósito de efectivo en la cuenta', null, 'deposito', null, null, null, 2);
select t_ok((select estado from movimientos where id = t_id('tr')) = 'vigente', 'traspaso entre custodias del mismo fondo');
insert into t_ids select 'tf', registrar_movimiento('traspaso', 1, 10000, current_date, 1, 'Apoyo del fondo general al radial', null, 'efectivo', null, null, 3);
select t_ok((select estado from movimientos where id = t_id('tf')) = 'por_aprobar', 'traspaso entre fondos requiere aprobación');

-- ===== Segundo factor =====
select guardar_config('Iglesia Ejemplo', null, '2026-10-01', 7, 0, true, 10, 'https://tesoreria.ejemplo.cl');
select t_fail($q$select registrar_movimiento('ingreso', 1, 1000, current_date, 1, 'Sin segundo factor', (select id from categorias where clave='ofrenda_culto'))$q$, 'quien registra necesita segundo factor');
select t_as(:T, 'aal2');
select t_ok(registrar_movimiento('ingreso', 1, 1000, current_date, 1, 'Con segundo factor', (select id from categorias where nombre='Donaciones'), 'efectivo', null, null, null, null, null, null, null, null, null, 'cccccccc-0000-4000-8000-000000000001') is not null, 'con segundo factor sí registra');
select t_as(:P); select t_ok(estado_cuenta() is not null, 'el aportante consulta sin segundo factor');
select t_as(:T, 'aal2'); select guardar_config('Iglesia Ejemplo', null, '2026-10-01', 7, 0, false, 10, 'https://tesoreria.ejemplo.cl');
select t_as(:T);

-- ===== Observaciones de la comisión revisora =====
select t_as(:V);
insert into t_ids select 'obs', crear_observacion('movimiento', 'M-'||(select folio from movimientos where id = t_id('g1')), 'Falta la boleta de la santa cena', 'alta', (select id from personas where email='tesorero@ejemplo.cl'));
select t_as(:T);
select responder_observacion(t_id('obs'), 'Se adjuntó la boleta');
select t_fail($q$select responder_observacion(t_id('obs'), 'Lo doy por aclarado', 'aclarada')$q$, 'solo la comisión da por aclarada una observación');
select t_as(:V); select responder_observacion(t_id('obs'), 'Revisado, conforme', 'aclarada');
select t_ok((select estado from observaciones where id = t_id('obs')) = 'aclarada' and (select count(*) from observacion_respuestas where observacion_id = t_id('obs')) = 2, 'observación con estado e historial');

-- ===== Prueba 5: cerrar con un egreso sin comprobante (noviembre) =====
select t_as(:T);
insert into t_ids select 'nov', registrar_movimiento('egreso', 1, 12000, '2026-11-20', 1, 'Útiles de aseo', (select id from categorias where nombre='Aseo'), 'efectivo', t_id('E'));
select t_as(:A); select aprobar_movimiento(t_id('nov'), true); select t_as(:T);
select t_fail($q$select preparar_cierre('2026-11')$q$, 'P5 no cierra con un egreso sin comprobante');
select t_fail($q$select justificar(t_id('nov'), 'corto')$q$, 'justificación demasiado corta');
select justificar(t_id('nov'), 'Compra en feria sin boleta; declaración firmada por el tesorero');
select t_ok(preparar_cierre('2026-11') ? 'sello', 'P5 cierra cuando el pendiente está justificado');
select t_as(:A); select cerrar_mes('2026-11'); select publicar_cierre('2026-11');
reset role; set role anon;
select t_ok(jsonb_array_length(resumen_publico() -> 'meses') = 1, 'la congregación ve el resumen publicado');
select t_ok(position('Aportante' in resumen_publico()::text) = 0 and position('Presidente' in resumen_publico()::text) = 0, 'el resumen público no tiene nombres');
reset role; set role authenticated;

-- ===== Prueba 10 y A2: cambio por fuera del sistema =====
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'A2 integridad verificada antes de alterar');
reset role;
alter table movimientos disable trigger user;
update movimientos set monto = 999 where id = (select id from t_ids where k = 'm1b');
alter table movimientos enable trigger user;
set role authenticated;
select t_ok(exists (select 1 from verificar_integridad() where problema = 'registro_alterado' and registro = t_id('m1b')::text and detalle like '%monto%'), 'P10 la verificación detecta el cambio directo e indica el registro');
reset role;
alter table movimientos disable trigger user;
update movimientos set monto = 19990 where id = (select id from t_ids where k = 'm1b');
alter table movimientos enable trigger user;
alter table bitacora disable trigger user;
update bitacora set datos = jsonb_set(datos, '{monto}', '1') where id = (select min(id) from bitacora where tabla = 'movimientos' and accion = 'INSERT');
alter table bitacora enable trigger user;
set role authenticated;
select t_ok(exists (select 1 from verificar_integridad() where problema = 'bitacora_alterada'), 'P10 la verificación detecta un cambio en la bitácora');
reset role;
alter table bitacora disable trigger user;
update bitacora set datos = jsonb_set(datos, '{monto}', to_jsonb((select monto from movimientos m where m.id::text = bitacora.registro))) where id = (select min(id) from bitacora where tabla = 'movimientos' and accion = 'INSERT');
alter table bitacora enable trigger user;
select t_fail($q$delete from bitacora$q$, 'A1 nadie borra la bitácora');
select t_fail($q$truncate movimientos cascade$q$, 'nadie vacía el libro');
set role authenticated;
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'integridad intacta otra vez');
select 'resumen: ' || count(*) || ' movimientos, ' || (select count(*) from bitacora) || ' registros en bitácora' from movimientos;

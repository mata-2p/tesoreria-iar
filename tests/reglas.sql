-- Pruebas de reglas de negocio y seguridad. Cada línea "ok" es una regla que la base de datos hizo cumplir.
-- Si aparece "FAIL", una regla dejó de funcionar. Los nombres son ficticios.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
create or replace function public.t_fail(q text, label text) returns text language plpgsql as $f$
begin execute q; return 'FAIL (no error): '||label; exception when others then return 'ok   '||label||' -> '||sqlerrm; end $f$;
create or replace function public.t_as(uid text, email text) returns void language sql as $f$ select set_config('request.jwt.claims', json_build_object('sub',uid,'email',email)::text, false) $f$;
grant execute on function public.t_fail(text,text), public.t_as(text,text) to authenticated;
set role authenticated;
-- desconocido no ve nada
select t_as('44444444-4444-4444-4444-444444444444','x@x.cl');
select 'personas visibles a desconocido: '||count(*) from personas;
-- El primer usuario inicializa y queda como tesorero
select t_as('11111111-1111-1111-1111-111111111111','tesorero@ejemplo.cl');
select 'init: '||(inicializar('Tesorero Ejemplo','12.345.678-5') is not null);
select t_as('44444444-4444-4444-4444-444444444444','x@x.cl');
select t_fail($q$select inicializar('Intruso')$q$,'segundo inicializar');
select t_as('11111111-1111-1111-1111-111111111111','tesorero@ejemplo.cl');
select t_fail($q$insert into movimientos(tipo,fecha,monto,categoria_id,descripcion,medio,estado,created_by) values ('ingreso',current_date,1,1,'xxx','x','registrado',mi_persona())$q$,'insert directo');
select t_fail($q$select guardar_persona(null,'Malo','11.111.111-2',null,'{contador}',null)$q$,'RUT invalido');
select 'ana: '||(guardar_persona(null,'Ana Soto','11.111.111-1','ana@ejemplo.cl','{contador}',null) is not null);
select 'pedro: '||(guardar_persona(null,'Pedro Rojas',null,null,'{contador}',null) is not null);
select 'pastor: '||(guardar_persona(null,'Pastor Juan',null,'Pastor@Ejemplo.cl','{revisor}','Pastor') is not null);
select guardar_config('Iglesia Ejemplo','',1250000,'2026-11-30',0,1700000);
-- Ana entra
select t_as('22222222-2222-2222-2222-222222222222','ana@ejemplo.cl');
select 'ana vinculada: '||(vincular_usuario() is not null);
select t_fail($q$select crear_acta(current_date,'Domingo','{"20000":10}',100000,0,0,null,null)$q$,'desglose no cuadra');
select t_fail($q$select crear_acta(current_date,'Domingo','{"3000":10}',30000,0,0,null,null)$q$,'denominacion invalida');
create temp table v(k text, id uuid);
insert into v select 'acta', crear_acta(current_date,'Domingo mañana','{"20000":10,"10000":5,"1000":23,"500":4}',180000,75000,20000,'Misiones',null);
select firmar_acta((select id from v where k='acta'));
select t_fail($q$select firmar_acta((select id from v where k='acta'))$q$,'doble firma misma persona');
select t_fail($q$update actas set total=1$q$,'update directo acta');
select t_fail($q$select depositar_acta((select id from v where k='acta'),current_date,275000,'1')$q$,'contador deposita');
-- tesorero: firma en papel de Pedro
select t_as('11111111-1111-1111-1111-111111111111','tesorero@ejemplo.cl');
select t_fail($q$select depositar_acta((select id from v where k='acta'),current_date,275000,'1')$q$,'depositar sin 2 firmas');
select firmar_acta_papel((select id from v where k='acta'),(select id from personas where nombre='Pedro Rojas'));
select 'estado acta: '||estado from actas;
select depositar_acta((select id from v where k='acta'),current_date,275000,'987654');
select 'ingresos creados: '||count(*)||' suma '||sum(monto) from movimientos where acta_id=(select id from v where k='acta');
-- egreso tesorero y autoaprobacion bloqueada
insert into v select 'luz', crear_movimiento('egreso',current_date,45990,(select id from categorias where nombre='Servicios básicos'),'Cuenta de luz noviembre','Transferencia','Enel','F-123',null,null);
select t_fail($q$select aprobar_egreso((select id from v where k='luz'),true,null)$q$,'tesorero aprueba lo suyo');
-- pastor
select t_as('33333333-3333-3333-3333-333333333333','pastor@ejemplo.cl');
select 'pastor vinculado: '||(vincular_usuario() is not null);
select t_fail($q$select aprobar_egreso((select id from v where k='luz'),false,'')$q$,'rechazo sin motivo');
select aprobar_egreso((select id from v where k='luz'),true,'ok');
select revisar_acta((select id from v where k='acta'));
select 'aportantes visibles a pastor: '||count(*) from aportantes;
-- rendicion
select t_as('11111111-1111-1111-1111-111111111111','tesorero@ejemplo.cl');
insert into v select 'rend', crear_rendicion(current_date,(select id from personas where nombre='Ana Soto'),'Materiales escuela dominical',50000,'Efectivo');
select t_as('22222222-2222-2222-2222-222222222222','ana@ejemplo.cl');
insert into v select 'gasto', agregar_gasto((select id from v where k='rend'),current_date,'Lápices',38500);
select presentar_rendicion((select id from v where k='rend'));
select t_as('33333333-3333-3333-3333-333333333333','pastor@ejemplo.cl');
select aprobar_egreso((select movimiento_id from rendiciones),true,null);
select cerrar_rendicion((select id from v where k='rend'),true);
select 'devolucion: '||monto from movimientos where categoria_id=(select id from categorias where nombre='Devolución de fondos');
-- aportantes
select t_as('11111111-1111-1111-1111-111111111111','tesorero@ejemplo.cl');
select t_fail($q$select guardar_aportante(null,'Sin consentimiento','11.111.111-1',null,null,false,null,null,null)$q$,'sin consentimiento');
insert into v select 'apo', guardar_aportante(null,'Rosa Díaz','11.111.111-1',null,null,true,current_date,'Ficha firmada',null);
select registrar_aporte((select id from v where k='apo'),current_date,100000,'diezmo',(select id from v where k='acta'),null);
select t_fail($q$select registrar_aporte((select id from v where k='apo'),current_date,90000,'diezmo',(select id from v where k='acta'),null)$q$,'aportes superan acta');
select 'aportes visibles a tesorero: '||count(*) from aportes;
-- cartola
select 'importadas: '||importar_cartola('[{"fecha":"2026-12-10","descripcion":"DEP EFECTIVO","documento":"987654","monto":275000,"saldo":1525000,"n":0},{"fecha":"2026-12-10","descripcion":"PAGO ENEL","monto":-45990,"saldo":1479010,"n":0},{"fecha":"2026-12-10","descripcion":"COMISION","monto":-1190,"n":0}]');
select 'reimportadas: '||importar_cartola('[{"fecha":"2026-12-10","descripcion":"PAGO ENEL","monto":-45990,"saldo":1479010,"n":0}]');
select conciliar((select id from v where k='luz'),(select id from cartola_lineas where monto=-45990));
select t_fail($q$select conciliar((select id from movimientos where categoria_id=(select id from categorias where nombre='Diezmos')),(select id from cartola_lineas where monto=-1190))$q$,'montos no coinciden');
select 'comision creada: '||(crear_movimiento('egreso',current_date,1190,(select id from categorias where nombre='Comisiones bancarias'),'Comisión mantención','Cargo automático',null,null,null,null) is not null);
select t_fail($q$select anular_movimiento((select id from v where k='luz'),'x')$q$,'anular sin motivo');
select anular_movimiento((select id from v where k='luz'),'Pago duplicado por error');
select 'cartola liberada: '||(movimiento_id is null) from cartola_lineas where monto=-45990;
select t_fail($q$delete from movimientos$q$,'delete directo');
select t_fail($q$select guardar_persona(mi_persona(),'Tesorero Ejemplo','12.345.678-5','tesorero@ejemplo.cl','{revisor}',null,true)$q$,'quitarse ultimo tesorero');
-- adjunto
select t_fail($q$select registrar_adjunto('movimiento',(select id from v where k='luz'),'otra/ruta.jpg','a.jpg','image/jpeg',10)$q$,'ruta invalida');
select 'bitacora: '||count(*) from bitacora;
select 'verificacion: '||registros||' intacta='||intacta from verificar_bitacora();
reset role;
select t_fail($q$update bitacora set accion='X' where id=3$q$,'alterar bitacora (incluso dueño)');
select t_fail($q$delete from bitacora$q$,'borrar bitacora');
-- tamper simulation bypassing triggers
alter table bitacora disable trigger bitacora_inmutable; update bitacora set datos='{"monto":1}' where id=5; alter table bitacora enable trigger bitacora_inmutable;
set role authenticated; select t_as('33333333-3333-3333-3333-333333333333','pastor@ejemplo.cl');
select 'tras alteracion: intacta='||intacta||' primer_error='||primer_error from verificar_bitacora();
select 'pastor ve bitacora restringida: '||count(*) from bitacora where restringido;

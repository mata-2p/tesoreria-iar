-- Consentimiento que da la propia persona en la app (diciembre 2026). Corre después de las demás pruebas, sobre la misma base.
-- Cada línea "ok" es una regla que la base hizo cumplir. "FAIL" indica una regla rota. Todos los nombres son ficticios.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set T '''11111111-1111-1111-1111-111111111111'',''tesorero@ejemplo.cl'''
\set C '''44444444-4444-4444-4444-444444444444'',''contadora@ejemplo.cl'''
\set P '''88888888-8888-8888-8888-888888888888'',''aportante@ejemplo.cl'''
\set Z '''eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'',''ajeno@ejemplo.cl'''
\set H '''aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'''

set role authenticated;
select t_as(:P);
select t_ok((select count(*) = 0 from consentimientos), 'K1 antes de responder, la persona no tiene respuestas');
select t_fail($q$select responder_consentimiento('2026-12', 'no-es-una-huella', true)$q$, 'K2 la huella del texto debe ser SHA-256');
select t_fail($q$select responder_consentimiento('', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', true)$q$, 'K3 la versión del aviso es obligatoria');
select responder_consentimiento('2026-12', :H, false);
select t_ok((select count(*) = 1 and bool_and(decision = 'rechaza') from consentimientos), 'K4 «No acepto» queda registrado');
select responder_consentimiento('2026-12', :H, true);
select t_ok((select decision = 'acepta' and version = '2026-12' and texto_sha256 = repeat('a', 64) and persona_id = mi_persona()
             from consentimientos order by created_at desc, id desc limit 1), 'K5 «Acepto» queda con su versión, la huella del texto y la persona');
select t_ok((select consentimiento and consentimiento_fecha = (now() at time zone 'America/Santiago')::date and consentimiento_medio like 'Aceptado por la persona en la app%'
             from personas where id = mi_persona()), 'K6 la ficha muestra que la persona aceptó en la app, con la fecha');
select retirar_consentimiento();
select t_ok((select decision = 'retira' from consentimientos order by created_at desc, id desc limit 1), 'K7 retirar es un botón y queda registrado');
select t_fail($q$select retirar_consentimiento()$q$, 'K8 no se retira lo que ya está retirado');
select t_fail($q$update consentimientos set decision = 'acepta'$q$, 'K9 una respuesta no se modifica');
select t_fail($q$delete from consentimientos$q$, 'K10 una respuesta no se borra');
select responder_consentimiento('2026-12', :H, true);

-- quién ve qué
select t_as(:C);
select t_ok((select count(*) = 0 from consentimientos where persona_id <> mi_persona()), 'K11 una persona no ve las respuestas de otra');
select responder_consentimiento('2026-12', :H, true);
select t_as(:T);
select t_ok((select count(distinct persona_id) >= 2 from consentimientos), 'K12 tesorería ve quién aceptó, no aceptó o retiró');
select t_as(:Z);
select t_fail($q$select responder_consentimiento('2026-12', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', true)$q$, 'K13 un usuario que no está en Personas no responde por nadie');

-- la ficha puede quedar con el consentimiento pendiente: la persona lo acepta al entrar, o tesorería lo marca cuando la autoriza
select t_as(:T);
insert into t_ids select 'K', guardar_persona(null,'Pendiente Ejemplo','persona','pendiente@ejemplo.cl');
select t_ok((select not consentimiento and consentimiento_fecha is null and consentimiento_medio is null from personas where id = t_id('K')),
            'K18 se agrega una persona sin consentimiento: queda pendiente, sin fecha ni medio');
select t_fail(format($q$select registrar_recibo(%L, 'aporte', 1000, 'efectivo', 1)$q$, t_id('K')), 'K19 a quien tiene el consentimiento pendiente no se le emite recibo');
select guardar_persona(t_id('K'),'Pendiente Ejemplo','persona','pendiente@ejemplo.cl',null,null,null,false,false,null,true,'2026-12-01','Formulario firmado');
select t_ok((select consentimiento and consentimiento_fecha = '2026-12-01' and consentimiento_medio = 'Formulario firmado' from personas where id = t_id('K')),
            'K20 tesorería lo marca después en la ficha, con su fecha y su medio');
select guardar_persona(t_id('K'),'Pendiente Ejemplo','persona','pendiente@ejemplo.cl',null,null,null,false,false,null,false,'2026-12-01','Formulario firmado');
select t_ok((select not consentimiento and consentimiento_fecha is null and consentimiento_medio is null from personas where id = t_id('K')),
            'K21 un consentimiento marcado por tesorería se puede desmarcar si fue un error, sin dejar fecha ni medio sueltos');
select guardar_persona(id, nombre, tipo, email, telefono, rut, cargo, directorio, familiar_directorio, familia_id, false, null, null, activo)
  from personas where email = 'aportante@ejemplo.cl';
select t_ok((select consentimiento and consentimiento_medio like 'Aceptado por la persona en la app%' from personas where email = 'aportante@ejemplo.cl'),
            'K22 si la persona lo aceptó en la app, editar su ficha no se lo quita: solo ella lo retira');
reset role;
select t_fail($q$update public.personas set consentimiento_fecha = null where email = 'aportante@ejemplo.cl'$q$, 'K23 la base no acepta un consentimiento sin su fecha');
set role authenticated;

-- ni siquiera el dueño de la base modifica o borra una respuesta, y queda en la bitácora
reset role;
select t_fail($q$update public.consentimientos set version = 'x'$q$, 'K14 tampoco el administrador de la base modifica una respuesta');
select t_fail($q$delete from public.consentimientos$q$, 'K15 tampoco el administrador de la base la borra');
select t_ok((select count(*) >= 5 from bitacora where tabla = 'consentimientos' and accion = 'INSERT'), 'K16 cada respuesta queda en la bitácora encadenada');
set role authenticated;
select t_as('77777777-7777-7777-7777-777777777777','revisora@ejemplo.cl');
select t_ok(not exists (select 1 from verificar_integridad()), 'K17 la bitácora sigue íntegra');

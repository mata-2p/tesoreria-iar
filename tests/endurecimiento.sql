-- Reglas de endurecimiento (diciembre 2026). Corre después de aceptacion.sql, sobre la misma base y con sus mismas personas ficticias.
-- Cada línea "ok" es una regla que la base hizo cumplir. "FAIL" indica una regla rota.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set T '''11111111-1111-1111-1111-111111111111'',''tesorero@ejemplo.cl'''
\set V '''77777777-7777-7777-7777-777777777777'',''revisora@ejemplo.cl'''
\set P '''88888888-8888-8888-8888-888888888888'',''aportante@ejemplo.cl'''
\set Z '''eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'',''ajeno@ejemplo.cl'''

-- ===== lo que queda expuesto como llamada directa =====
reset role;
select t_ok((select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 't\_%'
              and p.proconfig is null), 'E1 toda función fija su search_path');
select t_ok((select array_agg(p.proname::text order by p.proname) = array['confirmar_entrega_enlace','metas_publicas','resumen_publico','verificar_recibo']
               from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 't\_%'
                and has_function_privilege('anon', p.oid, 'execute')), 'E2 sin sesión solo se pueden llamar las cuatro funciones públicas');
-- Negar por defecto: toda función que la app puede llamar comprueba quién llama (rol, pertenencia o identidad),
-- o está en la lista de las que son públicas por diseño o no entregan datos.
select t_ok(coalesce((select string_agg(p.proname, ', ') from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname not like 't\_%' and p.prosecdef
     and has_function_privilege('authenticated', p.oid, 'execute')
     and p.prosrc !~ '(_actor\(|ve_tesoreria\(\)|ve_aportes\(\)|ve_bitacora\(\)|es_staff\(\)|es_miembro\(\)|mi_persona\(\)|auth\.uid\(\))'
     and p.proname not in ('resumen_publico','verificar_recibo','confirmar_entrega_enlace','metas_publicas','_tiene_respaldo')), '') = '',
  'E3 toda función que la app puede llamar comprueba quién llama');
select t_ok((select count(*) = 0 from pg_policies where schemaname in ('public','storage')
              and coalesce(qual, '') || coalesce(with_check, '') ~ '(ve_tesoreria|ve_aportes|ve_bitacora|es_staff|es_miembro|mi_persona|uid)\(\)'
              and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT (auth\.)?(ve_tesoreria|ve_aportes|ve_bitacora|es_staff|es_miembro|mi_persona|uid)\(\)', '', 'g')
                  ~ '(ve_tesoreria|ve_aportes|ve_bitacora|es_staff|es_miembro|mi_persona|uid)\(\)'),
  'E4 las políticas evalúan el rol una vez por consulta, no por fila');
-- Supabase entrega todos los permisos sobre lo nuevo en public (el stub de pruebas hace lo mismo): el esquema debe dejar solo la lectura.
select t_ok(coalesce((select string_agg(c.relname || ' (' || a.privilege_type || ')', ', ') from pg_class c cross join lateral aclexplode(c.relacl) a
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','S') and c.relname not like 't\_%' and a.grantee = 'anon'::regrole), '') = '',
  'E18 sin sesión no hay ningún permiso sobre tablas, vistas ni secuencias');
select t_ok(coalesce((select string_agg(c.relname || ' (' || a.privilege_type || ')', ', ') from pg_class c cross join lateral aclexplode(c.relacl) a
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','S') and c.relname not like 't\_%' and a.grantee = 'authenticated'::regrole
     and not (c.relkind in ('r','v') and a.privilege_type = 'SELECT')), '') = '',
  'E19 con sesión solo se pueden leer tablas y vistas: ningún otro permiso, y nada sobre secuencias');
select t_ok((select count(*) = 0 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname not like 't\_%' and not c.relrowsecurity),
  'E20 toda tabla tiene seguridad por fila');
set role authenticated;
select t_as(:T);
select t_fail($q$select _actor(array['tesorero'])$q$, 'E5 _actor no se puede llamar desde la app');
select t_fail($q$select _saldo_obligacion(t_id('hip'))$q$, 'E5 _saldo_obligacion no se puede llamar desde la app');
select t_fail($q$select _exigir(true, 'x')$q$, 'E5 _exigir no se puede llamar desde la app');
select t_fail($q$select _hoy()$q$, 'E5 _hoy no se puede llamar desde la app');
select t_fail($q$select _mes_cerrado(current_date)$q$, 'E5 _mes_cerrado no se puede llamar desde la app');
select t_fail($q$select _familia(t_id('T'), t_id('A'))$q$, 'E5 _familia no se puede llamar desde la app');
select t_fail($q$select _vinculado(t_id('A'))$q$, 'E5 _vinculado no se puede llamar desde la app');
select t_ok(version_esquema() >= 20261219, 'E6 la app puede leer la versión del esquema');

-- ===== validaciones de formato =====
select t_ok(validar_email('nombre.apellido@iglesia.cl') and not validar_email('sin-arroba.cl') and not validar_email('a@b') and not validar_email('a b@c.cl')
            and not validar_email('a..b@c.cl') and not validar_email('MAYUS@C.CL'), 'E7 formato de correo');
select t_ok(normalizar_telefono('9 1234 5678') = '+56912345678' and normalizar_telefono('+56 9 1234 5678') = '+56912345678'
            and normalizar_telefono('56912345678') = '+56912345678' and normalizar_telefono('(72) 223 4567') = '+56722234567'
            and normalizar_telefono('+1 415 555 0100') = '+14155550100' and normalizar_telefono('  ') is null, 'E8 el teléfono se guarda en un solo formato');
select t_fail($q$select guardar_persona(null,'Correo Malo','persona','correo-sin-arroba',null,null,null,false,false,null,true)$q$, 'E9 correo mal escrito');
select t_fail($q$select guardar_persona(null,'Fono Malo','persona',null,'12345',null,null,false,false,null,true)$q$, 'E9 teléfono demasiado corto');
select t_fail($q$select guardar_persona(null,'X','persona',null,null,null,null,false,false,null,true)$q$, 'E9 nombre de una letra');
insert into t_ids select 'val', guardar_persona(null,'  María   José   Ejemplo ','persona','  Maria.Jose@Ejemplo.CL ','9 8765 4321',null,null,false,false,null,true);
select t_ok((select nombre = 'María José Ejemplo' and email = 'maria.jose@ejemplo.cl' and telefono = '+56987654321' from personas where id = t_id('val')),
            'E10 nombre, correo y teléfono quedan normalizados');
-- (al terminar aceptacion.sql el rol de administrador lo tiene el tesorero de prueba)
select t_fail($q$select guardar_config('Iglesia Ejemplo', null, '2026-10-01', 7, 0, false, 10, 'http://tesoreria.ejemplo.cl')$q$, 'E11 la dirección pública exige https');
select t_fail($q$select guardar_config('I', null, '2026-10-01', 7, 0, false, 10, 'https://tesoreria.ejemplo.cl')$q$, 'E11 nombre de iglesia demasiado corto');
select guardar_config('Iglesia Ejemplo', null, '2026-10-01', 7, 0, false, 10, 'https://tesoreria.ejemplo.cl/');
select t_ok((select url_publica = 'https://tesoreria.ejemplo.cl' from config), 'E11 la dirección pública se guarda sin la barra final');

-- ===== límites de largo y de monto =====
select t_as(:T);
select t_fail(format($q$select registrar_movimiento('egreso', 1, 1000, current_date, 1, %L, (select id from categorias where nombre='Aseo'), 'efectivo')$q$, repeat('x', 301)),
              'E12 glosa de más de 300 caracteres');
select t_fail($q$select registrar_movimiento('egreso', 1, 100000000000, current_date, 1, 'Monto con ceros de más', (select id from categorias where nombre='Aseo'), 'efectivo')$q$,
              'E12 monto de doce cifras');
reset role;
select t_ok((select count(*) >= 65 from pg_constraint where conname ~ '^ck_.*_(largo|tope|rango)$' and convalidated), 'E13 los límites de largo, monto y fecha están activos y validados');
set role authenticated;

-- ===== enlace de confirmación de entrega =====
select t_ok(confirmar_entrega_enlace(repeat('a', 36) || '.1000000000') = '{"ok": false, "motivo": "vencido"}'::jsonb, 'E14 un enlace vencido se rechaza y lo dice');
select t_ok(confirmar_entrega_enlace('x'' or 1=1 --') = '{"ok": false}'::jsonb, 'E14 un enlace mal formado se rechaza');
select t_ok(confirmar_entrega_enlace(repeat('a', 36)) = '{"ok": false}'::jsonb, 'E14 un enlace desconocido se rechaza');

-- ===== balance anual (estatuto, art. 26 f) =====
select t_as(:V);
select t_ok((select bool_and((f ->> 'inicial')::bigint + (f ->> 'entradas')::bigint - (f ->> 'salidas')::bigint = (f ->> 'final')::bigint)
               from jsonb_array_elements(balance_anual(2026) -> 'fondos') f), 'E17 en el balance anual, saldo inicial + entradas − salidas = saldo final en cada fondo');
select t_ok((select sum((f ->> 'final')::bigint) from jsonb_array_elements(balance_anual(2026) -> 'fondos') f)
          = (select coalesce(sum(importe), 0) from v_asientos where fecha < date '2027-01-01'), 'E17 el saldo final del balance es la suma de los movimientos');
select t_ok((select sum((f ->> 'final')::bigint) from jsonb_array_elements(balance_anual(2026) -> 'fondos') f)
          = (select sum((c ->> 'final')::bigint) from jsonb_array_elements(balance_anual(2026) -> 'custodias') c)
            + (select coalesce(sum(importe), 0) from v_asientos where custodia_id is null and fecha < date '2027-01-01'),
            'E17 lo que suman los fondos es lo que hay en las custodias');
select t_ok((select bool_and((f ->> 'entradas')::bigint = (select coalesce(sum((m ->> 'entradas')::bigint), 0) from jsonb_array_elements(f -> 'meses') m))
               from jsonb_array_elements(balance_anual(2026) -> 'fondos') f), 'E17 las entradas del año son la suma de las de cada mes');
select t_as(:P);
select t_fail($q$select balance_anual(2026)$q$, 'E17 un aportante no puede ver el balance anual');
select t_as(:T);
select t_fail($q$select balance_anual(1500)$q$, 'E17 año fuera de rango');

-- ===== bitácora de ingresos =====
reset role;
select count(*) as n_antes from bitacora where tabla = 'sesion' \gset
set role authenticated;
select t_as(:Z);
select registrar_sesion();
select t_as(:P);
select registrar_sesion();
select registrar_sesion();
reset role;
select t_ok((select count(*) from bitacora where tabla = 'sesion') = :n_antes + 1, 'E15 solo personas habilitadas dejan su ingreso en la bitácora, una vez por minuto');
set role authenticated;
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'E16 la bitácora sigue íntegra después de estas pruebas');

-- ===== hora de Chile =====
reset role;
select t_ok(exists (select 1 from pg_db_role_setting s join pg_database d on d.oid = s.setdatabase
                    where d.datname = current_database() and s.setrole = 0 and 'timezone=america/santiago' = any(select lower(x) from unnest(s.setconfig) x)),
            'E21 la base trabaja en hora de Chile: una hora se muestra y se corta a fecha como en Chile');
select t_ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                        where n.nspname = 'public' and p.prosrc ~* '(_at|now\(\)|clock_timestamp\(\)|\mts)\)?::date'),
            'E22 ninguna función corta una hora a fecha sin pasarla antes a hora de Chile');
set role authenticated;

-- ===== la cartola dice quién transfirió: es un aporte con nombre =====
-- Todo esto se deshace al final: las pruebas que siguen parten con los mismos datos.
begin;
select t_as(:T);
select importar_cartola(2, jsonb_build_array(jsonb_build_object('fecha', current_date, 'descripcion', 'Transferencia recibida · EJEMPLO APORTANTE', 'documento', '900000000001', 'monto', 50001, 'n', 1))) as cart1 \gset
select importar_cartola(2, jsonb_build_array(jsonb_build_object('fecha', current_date, 'descripcion', 'Transferencia recibida · EJEMPLO APORTANTE', 'documento', '900000000001', 'monto', 50001, 'n', 1))) as cart2 \gset
select t_ok(:cart1 = 1 and :cart2 = 0, 'E23 importar dos veces el mismo período no duplica la transferencia');
select registrar_recibo(t_id('P'), 'cuota', 50001, 'transferencia', 2, current_date, t_id('cmp'), to_char(current_date, 'YYYY-MM')) ->> 'id' as rcart \gset
select conciliar((select id from movimientos where recibo_id = :'rcart'), (select id from cartola_lineas where documento = '900000000001'));
select t_ok((select l.movimiento_id is not null and m.conciliado and m.glosa not ilike '%aportante%' from cartola_lineas l join movimientos m on m.id = l.movimiento_id where l.documento = '900000000001'),
  'E24 el recibo de una cuota más $1 se une a su línea, y el movimiento no lleva el nombre de la persona');
select asignar_roles(t_id('S'), '{secretario}'), asignar_roles(t_id('A'), '{admin}') \g /dev/null
select t_as(:V);
select t_ok((select count(*) from cartola_lineas where documento = '900000000001') = 1, 'E25 la comisión revisora ve la cartola');
select t_as('99999999-9999-9999-9999-999999999999','secretario@ejemplo.cl');
select t_ok((select count(*) from cartola_lineas) = 0, 'E26 el secretario no ve la cartola: trae los nombres de quienes aportan');
select t_as('22222222-2222-2222-2222-222222222222','presidente@ejemplo.cl');
select t_ok((select count(*) from cartola_lineas) = 0 and (select count(*) from bitacora) > 0 and (select count(*) from bitacora where tabla = 'cartola_lineas') = 0,
  'E27 un administrador sin otro rol ve la bitácora, pero no las líneas de la cartola');
select t_as(:P);
select t_ok((select count(*) from cartola_lineas) = 0, 'E28 un aportante no ve la cartola');
select t_as(:V);
select t_as(:T);
select anonimizar_persona(t_id('P'), 'La persona lo pidió por escrito') \g /dev/null
select t_ok((select descripcion from cartola_lineas where documento = '900000000001') = 'Transferencia recibida · persona retirada', 'E29 al retirar los datos de una persona, su nombre también sale de la cartola');
select importar_cartola(2, jsonb_build_array(jsonb_build_object('fecha', current_date, 'descripcion', 'Transferencia recibida · EJEMPLO APORTANTE', 'documento', '900000000001', 'monto', 50001, 'n', 1))) as cart3 \gset
select t_ok(:cart3 = 0, 'E30 y volver a importar ese período no lo trae de vuelta');
select t_as(:V);
select t_ok(not exists (select 1 from verificar_integridad()), 'E31 la bitácora sigue íntegra con las líneas de la cartola');
rollback;

-- ===== invitaciones: quién puede y a quién =====
begin;
select t_as(:T);
insert into t_ids select 'invit', guardar_persona(null, 'Invitada De Prueba', 'persona', 'invitada@ejemplo.cl', null, null, null, false, false, null, false, null, null, true, 'Invitada', 'De Prueba', null);
select t_fail($q$select preparar_invitacion(t_id('invit'))$q$, 'E32 no se invita a quien no tiene un rol');
select asignar_roles(t_id('invit'), '{secretario}') \g /dev/null
select t_ok(preparar_invitacion(t_id('invit')) = '{"email":"invitada@ejemplo.cl"}'::jsonb, 'E33 el administrador puede invitar, y la base entrega solo el correo');
select t_ok((select invitado_at is null from personas where id = t_id('invit')), 'E34 preparar no la da por enviada');
select anotar_invitacion(t_id('invit')) \g /dev/null
select t_ok((select invitado_at is not null from personas where id = t_id('invit')) and exists (select 1 from bitacora where tabla = 'personas' and registro = t_id('invit')::text and datos ? 'invitado_at'), 'E35 la invitación enviada queda en la ficha y en la bitácora');
select t_fail($q$select preparar_invitacion(t_id('invit'))$q$, 'E36 no se puede enviar otra antes de un minuto');
select guardar_persona(t_id('invit'), 'Invitada De Prueba', 'persona', 'invitada2@ejemplo.cl', null, null, null, false, false, null, false, null, null, true, 'Invitada', 'De Prueba', null) \g /dev/null
select t_ok((select invitado_at is null from personas where id = t_id('invit')), 'E37 si cambia su correo, la invitación anterior ya no cuenta');
select t_fail($q$select preparar_invitacion(t_id('P'))$q$, 'E38 no se invita a quien ya entró a la app');
select t_as(:V);
select t_fail($q$select preparar_invitacion(t_id('invit'))$q$, 'E39 quien no es administrador no puede invitar');
select t_fail($q$select anotar_invitacion(t_id('invit'))$q$, 'E40 ni anotar una invitación');
select t_ok(not has_function_privilege('anon', 'public.preparar_invitacion(uuid)', 'execute') and not has_function_privilege('anon', 'public.anotar_invitacion(uuid)', 'execute'), 'E41 sin entrar a la app no se puede ni preguntar');
rollback;

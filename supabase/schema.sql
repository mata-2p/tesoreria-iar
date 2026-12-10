-- =====================================================================
--  Tesorería para iglesias · esquema de base de datos (Supabase / Postgres)
--  Ejecutar completo en: Supabase > SQL Editor > New query > Run.
--  Es seguro volver a ejecutarlo: crea lo que falta y reemplaza funciones.
--
--  Principios:
--   * Ninguna tabla se escribe directo desde la app: todo cambio pasa por
--     funciones (RPC) que validan rol, estado y separación de funciones.
--   * Nada se borra: los errores se anulan con motivo.
--   * Cada cambio queda en una bitácora encadenada por hash (inalterable).
--   * Los datos de aportantes (RUT, diezmos) solo los ve el tesorero.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- utilidades ----------
create or replace function public.validar_rut(r text) returns boolean
language plpgsql immutable set search_path = public as $$
declare s text; dv text; suma int := 0; m int := 2; i int; res int; calc text;
begin
  if r is null then return false; end if;
  s := upper(regexp_replace(r, '[^0-9kK]', '', 'g'));
  if length(s) < 2 then return false; end if;
  dv := right(s, 1); s := left(s, length(s) - 1);
  if s !~ '^[0-9]+$' then return false; end if;
  for i in reverse length(s)..1 loop
    suma := suma + substr(s, i, 1)::int * m;
    m := case when m = 7 then 2 else m + 1 end;
  end loop;
  res := 11 - (suma % 11);
  calc := case res when 11 then '0' when 10 then 'K' else res::text end;
  return calc = dv;
end $$;

create or replace function public.normalizar_rut(r text) returns text
language sql immutable set search_path = public as $$
  select case when r is null or trim(r) = '' then null else
    ltrim(left(upper(regexp_replace(r, '[^0-9kK]', '', 'g')), -1), '0') || '-' ||
    right(upper(regexp_replace(r, '[^0-9kK]', '', 'g')), 1) end
$$;

-- ---------- tablas ----------
create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  iglesia text not null default 'Mi iglesia',
  rut text,
  saldo_inicial bigint not null default 0,
  fecha_saldo date,
  umbral_autoaprobacion bigint not null default 0 check (umbral_autoaprobacion >= 0),
  umbral_donacion bigint not null default 1700000 check (umbral_donacion >= 0),
  inicializado boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict do nothing;

create table if not exists public.personas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 1),
  rut text unique check (rut is null or public.validar_rut(rut)),
  email text unique check (email is null or (email = lower(email) and email like '%_@_%')),
  user_id uuid unique,
  roles text[] not null default '{consulta}'
    check (cardinality(roles) > 0 and roles <@ array['tesorero','contador','revisor','consulta']),
  cargo text,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.categorias (
  id serial primary key,
  tipo text not null check (tipo in ('ingreso','egreso')),
  nombre text not null check (length(trim(nombre)) > 1),
  posible_renta boolean not null default false,
  sistema boolean not null default false,
  activo boolean not null default true,
  unique (tipo, nombre)
);

create table if not exists public.presupuestos (
  anio int not null check (anio between 2000 and 2100),
  categoria_id int not null references public.categorias(id),
  monto bigint not null check (monto >= 0),
  primary key (anio, categoria_id)
);

create table if not exists public.aportantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  rut text unique check (rut is null or public.validar_rut(rut)),
  email text,
  telefono text,
  consentimiento boolean not null default false,
  consentimiento_fecha date,
  consentimiento_medio text,
  anonimizado boolean not null default false,
  activo boolean not null default true,
  notas text,
  created_by uuid references public.personas(id),
  created_at timestamptz not null default now(),
  check (anonimizado or not consentimiento or consentimiento_fecha is not null)
);

create table if not exists public.actas (
  id uuid primary key default gen_random_uuid(),
  numero int generated always as identity unique,
  fecha date not null,
  culto text not null,
  denominaciones jsonb not null default '{}',
  total bigint not null check (total > 0),
  diezmos bigint not null default 0 check (diezmos >= 0),
  ofrenda bigint not null default 0 check (ofrenda >= 0),
  especial bigint not null default 0 check (especial >= 0),
  especial_motivo text,
  observaciones text,
  estado text not null default 'borrador' check (estado in ('borrador','firmada','depositada')),
  deposito_fecha date,
  deposito_monto bigint,
  deposito_comprobante text,
  depositado_por uuid references public.personas(id),
  depositado_at timestamptz,
  revisado_por uuid references public.personas(id),
  revisado_at timestamptz,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  check (diezmos + ofrenda + especial = total)
);

create table if not exists public.acta_firmas (
  acta_id uuid not null references public.actas(id),
  persona_id uuid not null references public.personas(id),
  via text not null check (via in ('usuario','papel')),
  registrado_por uuid not null references public.personas(id),
  firmado_at timestamptz not null default now(),
  primary key (acta_id, persona_id)
);

create table if not exists public.rendiciones (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  responsable uuid not null references public.personas(id),
  proposito text not null,
  monto bigint not null check (monto > 0),
  estado text not null default 'abierta' check (estado in ('abierta','presentada','cerrada')),
  movimiento_id uuid,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  presentado_at timestamptz,
  cerrado_por uuid references public.personas(id),
  cerrado_at timestamptz
);

create table if not exists public.movimientos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('ingreso','egreso')),
  fecha date not null,
  monto bigint not null check (monto > 0),
  categoria_id int not null references public.categorias(id),
  descripcion text not null check (length(trim(descripcion)) > 2),
  medio text not null,
  beneficiario text,
  documento text,
  solicitado_por uuid references public.personas(id),
  estado text not null check (estado in ('registrado','pendiente','aprobado','rechazado','anulado')),
  acta_id uuid references public.actas(id),
  rendicion_id uuid references public.rendiciones(id),
  conciliado boolean not null default false,
  conciliado_nota text,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  aprobado_por uuid references public.personas(id),
  aprobado_at timestamptz,
  aprobacion_auto boolean not null default false,
  nota_aprobacion text,
  anulado_por uuid references public.personas(id),
  anulado_at timestamptz,
  motivo_anulacion text
);

create table if not exists public.rendicion_gastos (
  id uuid primary key default gen_random_uuid(),
  rendicion_id uuid not null references public.rendiciones(id),
  fecha date not null,
  descripcion text not null,
  monto bigint not null check (monto > 0),
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);

create table if not exists public.aportes (
  id uuid primary key default gen_random_uuid(),
  aportante_id uuid not null references public.aportantes(id),
  fecha date not null,
  monto bigint not null check (monto > 0),
  tipo text not null check (tipo in ('diezmo','ofrenda','donacion')),
  acta_id uuid references public.actas(id),
  movimiento_id uuid references public.movimientos(id),
  anulado boolean not null default false,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);

create table if not exists public.cartola_lineas (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  descripcion text not null,
  documento text,
  monto bigint not null check (monto <> 0),
  saldo bigint,
  huella text not null unique,
  lote uuid not null,
  importado_por uuid not null references public.personas(id),
  importado_at timestamptz not null default now(),
  movimiento_id uuid unique references public.movimientos(id),
  ignorada boolean not null default false,
  nota text
);

create table if not exists public.adjuntos (
  id uuid primary key default gen_random_uuid(),
  entidad text not null check (entidad in ('acta','deposito','movimiento','gasto','aportante')),
  entidad_id uuid not null,
  path text not null unique,
  nombre text not null,
  mime text,
  bytes int,
  subido_por uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);

create table if not exists public.bitacora (
  id bigint generated always as identity primary key,
  ts timestamptz not null default clock_timestamp(),
  user_id uuid,
  persona_id uuid,
  accion text not null,
  tabla text not null,
  registro text,
  datos jsonb,
  restringido boolean not null default false,
  hash_prev text,
  hash text not null
);

alter table public.cartola_lineas add column if not exists acta_id uuid unique references public.actas(id);

create index if not exists movimientos_fecha_idx on public.movimientos (fecha);
create index if not exists aportes_aportante_idx on public.aportes (aportante_id, fecha);
create index if not exists adjuntos_entidad_idx on public.adjuntos (entidad, entidad_id);
create index if not exists cartola_fecha_idx on public.cartola_lineas (fecha);

-- ---------- categorías base ----------
insert into public.categorias (tipo, nombre, sistema, posible_renta) values
 ('ingreso','Diezmos',true,false),('ingreso','Ofrenda general',true,false),('ingreso','Ofrenda especial',true,false),
 ('ingreso','Ofrenda digital',false,false),('ingreso','Donaciones',false,false),('ingreso','Devolución de fondos',true,false),
 ('ingreso','Arriendos y servicios cobrados',false,true),('ingreso','Intereses bancarios',false,true),('ingreso','Otros ingresos',false,false),
 ('egreso','Arriendo y gastos comunes',false,false),('egreso','Servicios básicos',false,false),('egreso','Honorarios y sueldos',false,false),
 ('egreso','Ayuda social',false,false),('egreso','Misiones',false,false),('egreso','Mantención y reparaciones',false,false),
 ('egreso','Ministerios y materiales',false,false),('egreso','Eventos y actividades',false,false),('egreso','Comisiones bancarias',false,false),
 ('egreso','Fondos por rendir',true,false),('egreso','Otros egresos',false,false)
on conflict (tipo, nombre) do nothing;

-- ---------- identidad y roles ----------
create or replace function public.mi_persona() returns uuid
language sql stable security definer set search_path = public as $$
  select id from personas where user_id = auth.uid() and activo
$$;

create or replace function public.tiene_rol(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personas where user_id = auth.uid() and activo and r = any(roles))
$$;

create or replace function public.es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personas where user_id = auth.uid() and activo)
$$;

create or replace function public._exigir(cond boolean, msg text) returns void
language plpgsql volatile as $$
begin if not coalesce(cond, false) then raise exception using message = msg, errcode = 'P0001'; end if; end $$;

create or replace function public._persona() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare p uuid;
begin
  p := mi_persona();
  if p is null then raise exception using message = 'Tu usuario no está habilitado en la tesorería.', errcode = 'P0001'; end if;
  return p;
end $$;

-- ---------- bitácora encadenada ----------
create or replace function public._bitacora() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare d jsonb; k text; prev text; h text; reg text; t timestamptz := clock_timestamp(); rid record;
begin
  if TG_OP = 'INSERT' then
    d := to_jsonb(new);
  else
    d := '{}'::jsonb;
    for k in select jsonb_object_keys(to_jsonb(new)) loop
      if (to_jsonb(new) -> k) is distinct from (to_jsonb(old) -> k) then
        d := d || jsonb_build_object(k, jsonb_build_array(to_jsonb(old) -> k, to_jsonb(new) -> k));
      end if;
    end loop;
    if d = '{}'::jsonb then return new; end if;
  end if;
  reg := coalesce(to_jsonb(new) ->> 'id', concat_ws('/', to_jsonb(new) ->> 'acta_id', to_jsonb(new) ->> 'persona_id', to_jsonb(new) ->> 'anio', to_jsonb(new) ->> 'categoria_id'));
  perform pg_advisory_xact_lock(7311);
  select hash into prev from bitacora order by id desc limit 1;
  h := encode(extensions.digest(coalesce(prev, '') || '|' || to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || TG_TABLE_NAME || '|' || coalesce(reg, '') || '|' || TG_OP || '|' || d::text, 'sha256'), 'hex');
  insert into bitacora (ts, user_id, persona_id, accion, tabla, registro, datos, restringido, hash_prev, hash)
  values (t, auth.uid(), mi_persona(), TG_OP, TG_TABLE_NAME, reg, d, TG_TABLE_NAME in ('aportantes','aportes'), prev, h);
  return new;
end $$;

create or replace function public._inmutable() returns trigger
language plpgsql as $$
begin
  raise exception using message = 'Este registro no se puede ' || case TG_OP when 'DELETE' then 'borrar' when 'TRUNCATE' then 'vaciar' else 'modificar' end || '. Anúlalo con un motivo.', errcode = 'P0001';
end $$;

do $$
declare t text;
begin
  foreach t in array array['config','personas','categorias','presupuestos','aportantes','actas','acta_firmas','rendiciones','movimientos','rendicion_gastos','aportes','cartola_lineas','adjuntos'] loop
    execute format('drop trigger if exists bitacora_trg on public.%I', t);
    execute format('create trigger bitacora_trg after insert or update on public.%I for each row execute function public._bitacora()', t);
    execute format('drop trigger if exists no_borrar_trg on public.%I', t);
    execute format('create trigger no_borrar_trg before delete on public.%I for each row execute function public._inmutable()', t);
    execute format('drop trigger if exists no_vaciar_trg on public.%I', t);
    execute format('create trigger no_vaciar_trg before truncate on public.%I for each statement execute function public._inmutable()', t);
  end loop;
end $$;
drop trigger if exists bitacora_inmutable on public.bitacora;
create trigger bitacora_inmutable before update or delete on public.bitacora for each row execute function public._inmutable();
drop trigger if exists bitacora_no_vaciar on public.bitacora;
create trigger bitacora_no_vaciar before truncate on public.bitacora for each statement execute function public._inmutable();

-- Campos clave de un acta o movimiento no cambian después de creados
create or replace function public._proteger_campos() returns trigger
language plpgsql as $$
begin
  if TG_TABLE_NAME = 'actas' then
    if (new.fecha, new.culto, new.denominaciones, new.total, new.diezmos, new.ofrenda, new.especial, new.created_by)
       is distinct from (old.fecha, old.culto, old.denominaciones, old.total, old.diezmos, old.ofrenda, old.especial, old.created_by) then
      raise exception using message = 'El conteo de un acta no se puede modificar.', errcode = 'P0001';
    end if;
  elsif TG_TABLE_NAME = 'movimientos' then
    if (new.tipo, new.fecha, new.monto, new.categoria_id, new.created_by, new.acta_id)
       is distinct from (old.tipo, old.fecha, old.monto, old.categoria_id, old.created_by, old.acta_id) then
      raise exception using message = 'El monto, fecha o categoría de un movimiento no se pueden modificar. Anúlalo y créalo de nuevo.', errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists proteger_trg on public.actas;
create trigger proteger_trg before update on public.actas for each row execute function public._proteger_campos();
drop trigger if exists proteger_trg on public.movimientos;
create trigger proteger_trg before update on public.movimientos for each row execute function public._proteger_campos();

-- ---------- seguridad a nivel de fila (solo lectura desde la app) ----------
do $$
declare t text;
begin
  foreach t in array array['config','personas','categorias','presupuestos','aportantes','actas','acta_firmas','rendiciones','movimientos','rendicion_gastos','aportes','cartola_lineas','adjuntos','bitacora'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists leer on public.%I', t);
  end loop;
  foreach t in array array['config','personas','categorias','presupuestos','actas','acta_firmas','rendiciones','movimientos','rendicion_gastos','cartola_lineas'] loop
    execute format('create policy leer on public.%I for select to authenticated using (public.es_miembro())', t);
  end loop;
end $$;
create policy leer on public.aportantes for select to authenticated using (public.tiene_rol('tesorero'));
create policy leer on public.aportes for select to authenticated using (public.tiene_rol('tesorero'));
create policy leer on public.adjuntos for select to authenticated
  using (public.es_miembro() and (entidad <> 'aportante' or public.tiene_rol('tesorero')));
create policy leer on public.bitacora for select to authenticated
  using (public.tiene_rol('tesorero') or (public.tiene_rol('revisor') and not restringido));

-- ---------- archivos (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('respaldos', 'respaldos', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
drop policy if exists respaldos_subir on storage.objects;
create policy respaldos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'respaldos' and public.es_miembro()
              and (split_part(name, '/', 1) <> 'aportante' or public.tiene_rol('tesorero')));
drop policy if exists respaldos_leer on storage.objects;
create policy respaldos_leer on storage.objects for select to authenticated
  using (bucket_id = 'respaldos' and public.es_miembro()
         and (split_part(name, '/', 1) <> 'aportante' or public.tiene_rol('tesorero')));

-- =====================================================================
--  FUNCIONES (RPC) · la única forma de escribir
-- =====================================================================

create or replace function public.inicializar(p_nombre text, p_rut text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid; e text := lower(auth.jwt() ->> 'email');
begin
  perform pg_advisory_xact_lock(7312);
  perform _exigir(auth.uid() is not null, 'Debes iniciar sesión.');
  perform _exigir(not (select inicializado from config where id = 1) and not exists (select 1 from personas), 'La tesorería ya fue configurada.');
  insert into personas (nombre, rut, email, user_id, roles)
  values (trim(p_nombre), normalizar_rut(nullif(p_rut, '')), e, auth.uid(), '{tesorero}') returning id into p;
  update config set inicializado = true, updated_at = now() where id = 1;
  return p;
end $$;

create or replace function public.vincular_usuario() returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid; e text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or e is null then return null; end if;
  select id into p from personas where user_id = auth.uid();
  if p is not null then return p; end if;
  update personas set user_id = auth.uid() where email = e and user_id is null and activo returning id into p;
  return p;
end $$;

create or replace function public.guardar_persona(p_id uuid, p_nombre text, p_rut text, p_email text, p_roles text[], p_cargo text, p_activo boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare r uuid; v_email text := nullif(lower(trim(p_email)), ''); old personas;
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero administra el equipo.');
  if p_id is null then
    insert into personas (nombre, rut, email, roles, cargo, activo)
    values (trim(p_nombre), normalizar_rut(nullif(p_rut, '')), v_email, p_roles, nullif(trim(p_cargo), ''), true) returning id into r;
  else
    select * into old from personas where id = p_id;
    perform _exigir(found, 'Persona no encontrada.');
    update personas set nombre = trim(p_nombre), rut = normalizar_rut(nullif(p_rut, '')), email = v_email, roles = p_roles,
      cargo = nullif(trim(p_cargo), ''), activo = p_activo,
      user_id = case when v_email is distinct from old.email then null else user_id end
    where id = p_id returning id into r;
  end if;
  perform _exigir(exists (select 1 from personas where activo and 'tesorero' = any(roles) and user_id is not null), 'Debe quedar al menos un tesorero activo con usuario.');
  return r;
end $$;

create or replace function public.guardar_config(p_iglesia text, p_rut text, p_saldo bigint, p_fecha date, p_umbral bigint, p_umbral_donacion bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero cambia la configuración.');
  perform _exigir(p_rut is null or p_rut = '' or validar_rut(p_rut), 'El RUT de la iglesia no es válido.');
  update config set iglesia = trim(p_iglesia), rut = normalizar_rut(nullif(p_rut, '')), saldo_inicial = p_saldo, fecha_saldo = p_fecha,
    umbral_autoaprobacion = p_umbral, umbral_donacion = p_umbral_donacion, updated_at = now() where id = 1;
end $$;

create or replace function public.guardar_categoria(p_id int, p_tipo text, p_nombre text, p_renta boolean, p_activo boolean) returns int
language plpgsql security definer set search_path = public as $$
declare r int;
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero administra categorías.');
  if p_id is null then
    insert into categorias (tipo, nombre, posible_renta) values (p_tipo, trim(p_nombre), p_renta) returning id into r;
  else
    perform _exigir(not (select sistema from categorias where id = p_id) or p_activo, 'Esta categoría la usa el sistema y no se puede desactivar.');
    update categorias set nombre = case when sistema then nombre else trim(p_nombre) end, posible_renta = p_renta, activo = p_activo where id = p_id returning id into r;
  end if;
  return r;
end $$;

create or replace function public.guardar_presupuesto(p_anio int, p_categoria int, p_monto bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero define el presupuesto.');
  insert into presupuestos (anio, categoria_id, monto) values (p_anio, p_categoria, p_monto)
  on conflict (anio, categoria_id) do update set monto = excluded.monto;
end $$;

-- ---------- actas ----------
create or replace function public.crear_acta(p_fecha date, p_culto text, p_den jsonb, p_diezmos bigint, p_ofrenda bigint, p_especial bigint, p_motivo text, p_obs text) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); t bigint := 0; k text; n bigint; r uuid;
begin
  perform _exigir(tiene_rol('contador') or tiene_rol('tesorero'), 'Solo contadores o el tesorero crean actas.');
  perform _exigir(p_fecha <= current_date, 'La fecha del acta no puede ser futura.');
  for k, n in select key, value::bigint from jsonb_each_text(p_den) loop
    perform _exigir(k in ('20000','10000','5000','2000','1000','500','100','50','10'), 'Denominación no válida: ' || k);
    perform _exigir(n >= 0, 'Cantidades negativas no permitidas.');
    t := t + k::bigint * n;
  end loop;
  perform _exigir(t > 0, 'El acta debe tener efectivo contado.');
  perform _exigir(t = coalesce(p_diezmos,0) + coalesce(p_ofrenda,0) + coalesce(p_especial,0), 'El desglose no cuadra con el total contado.');
  insert into actas (fecha, culto, denominaciones, total, diezmos, ofrenda, especial, especial_motivo, observaciones, created_by)
  values (p_fecha, p_culto, p_den, t, coalesce(p_diezmos,0), coalesce(p_ofrenda,0), coalesce(p_especial,0), nullif(trim(p_motivo),''), nullif(trim(p_obs),''), p)
  returning id into r;
  return r;
end $$;

create or replace function public._firmar(p_acta uuid, p_firmante uuid, p_via text, p_reg uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a actas; c int;
begin
  select * into a from actas where id = p_acta for update;
  perform _exigir(found, 'Acta no encontrada.');
  perform _exigir(a.estado = 'borrador', 'El acta ya tiene sus dos firmas.');
  perform _exigir(not exists (select 1 from acta_firmas where acta_id = p_acta and persona_id = p_firmante), 'Esa persona ya firmó esta acta.');
  perform _exigir(exists (select 1 from personas where id = p_firmante and activo and roles && array['contador','tesorero']), 'Solo firman contadores o el tesorero.');
  insert into acta_firmas (acta_id, persona_id, via, registrado_por) values (p_acta, p_firmante, p_via, p_reg);
  select count(*) into c from acta_firmas where acta_id = p_acta;
  if c >= 2 then update actas set estado = 'firmada' where id = p_acta; end if;
end $$;

create or replace function public.firmar_acta(p_acta uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona();
begin
  perform _firmar(p_acta, p, 'usuario', p);
end $$;

create or replace function public.firmar_acta_papel(p_acta uuid, p_persona uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona();
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero registra firmas en papel.');
  perform _exigir(p_persona <> p, 'Tu propia firma debe ser con tu usuario.');
  perform _exigir((select user_id is null from personas where id = p_persona), 'Esa persona tiene usuario: debe firmar ella misma.');
  perform _firmar(p_acta, p_persona, 'papel', p);
end $$;

create or replace function public.depositar_acta(p_acta uuid, p_fecha date, p_monto bigint, p_comprobante text) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); a actas; d text;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero registra depósitos.');
  select * into a from actas where id = p_acta for update;
  perform _exigir(found and a.estado = 'firmada', 'El acta debe estar firmada por dos personas antes del depósito.');
  perform _exigir(p_monto > 0, 'Monto de depósito no válido.');
  perform _exigir(p_fecha >= a.fecha and p_fecha <= current_date, 'La fecha del depósito no es válida.');
  update actas set estado = 'depositada', deposito_fecha = p_fecha, deposito_monto = p_monto, deposito_comprobante = nullif(trim(p_comprobante), ''),
    depositado_por = p, depositado_at = now() where id = p_acta;
  d := 'Acta N° ' || a.numero || ' · ' || a.culto || ' ' || to_char(a.fecha, 'DD-MM-YYYY');
  if a.diezmos > 0 then
    insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, documento, estado, acta_id, created_by)
    values ('ingreso', p_fecha, a.diezmos, (select id from categorias where tipo='ingreso' and nombre='Diezmos'), 'Diezmos · ' || d, 'Depósito efectivo', p_comprobante, 'registrado', a.id, p);
  end if;
  if a.ofrenda > 0 then
    insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, documento, estado, acta_id, created_by)
    values ('ingreso', p_fecha, a.ofrenda, (select id from categorias where tipo='ingreso' and nombre='Ofrenda general'), 'Ofrenda · ' || d, 'Depósito efectivo', p_comprobante, 'registrado', a.id, p);
  end if;
  if a.especial > 0 then
    insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, documento, estado, acta_id, created_by)
    values ('ingreso', p_fecha, a.especial, (select id from categorias where tipo='ingreso' and nombre='Ofrenda especial'),
      'Ofrenda especial' || coalesce(' (' || a.especial_motivo || ')', '') || ' · ' || d, 'Depósito efectivo', p_comprobante, 'registrado', a.id, p);
  end if;
end $$;

create or replace function public.revisar_acta(p_acta uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona();
begin
  perform _exigir(tiene_rol('revisor'), 'Solo el pastor o revisor marca actas como revisadas.');
  perform _exigir(exists (select 1 from actas where id = p_acta and estado <> 'borrador' and revisado_por is null), 'El acta no está lista para revisión o ya fue revisada.');
  update actas set revisado_por = p, revisado_at = now() where id = p_acta;
end $$;

-- ---------- movimientos ----------
create or replace function public.crear_movimiento(p_tipo text, p_fecha date, p_monto bigint, p_categoria int, p_desc text, p_medio text,
  p_benef text default null, p_doc text default null, p_solicitado uuid default null, p_cartola uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); c categorias; u bigint; est text := 'pendiente'; auto boolean := false; r uuid; l cartola_lineas;
begin
  perform _exigir(p_monto > 0, 'El monto debe ser mayor que cero.');
  perform _exigir(p_fecha <= current_date + 1, 'La fecha no puede ser futura.');
  select * into c from categorias where id = p_categoria;
  perform _exigir(found and c.activo and c.tipo = p_tipo, 'Categoría no válida para este tipo de movimiento.');
  if p_tipo = 'ingreso' then
    perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero registra ingresos.');
    est := 'registrado';
  else
    perform _exigir(tiene_rol('tesorero') or tiene_rol('contador') or tiene_rol('revisor'), 'Tu rol no permite solicitar egresos.');
    select umbral_autoaprobacion into u from config where id = 1;
    if tiene_rol('tesorero') and u > 0 and p_monto <= u then est := 'aprobado'; auto := true; end if;
  end if;
  insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, beneficiario, documento, solicitado_por, estado, created_by, aprobacion_auto, aprobado_at)
  values (p_tipo, p_fecha, p_monto, p_categoria, trim(p_desc), p_medio, nullif(trim(p_benef),''), nullif(trim(p_doc),''),
    case when p_tipo = 'egreso' then coalesce(p_solicitado, p) end, est, p, auto, case when auto then now() end)
  returning id into r;
  if p_cartola is not null then perform conciliar(r, p_cartola); end if;
  return r;
end $$;

create or replace function public.aprobar_egreso(p_mov uuid, p_aprobar boolean, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); m movimientos;
begin
  perform _exigir(tiene_rol('revisor') or tiene_rol('tesorero'), 'Solo el pastor, revisor o tesorero aprueban egresos.');
  select * into m from movimientos where id = p_mov for update;
  perform _exigir(found and m.estado = 'pendiente', 'Este egreso no está pendiente de aprobación.');
  perform _exigir(p <> m.created_by and p is distinct from m.solicitado_por, 'No puedes aprobar un egreso que pediste o registraste.');
  perform _exigir(p_aprobar or length(trim(coalesce(p_nota,''))) > 2, 'Para rechazar escribe el motivo.');
  update movimientos set estado = case when p_aprobar then 'aprobado' else 'rechazado' end, aprobado_por = p, aprobado_at = now(),
    nota_aprobacion = nullif(trim(p_nota), '') where id = p_mov;
end $$;

create or replace function public.anular_movimiento(p_mov uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); m movimientos;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero anula movimientos.');
  perform _exigir(length(trim(coalesce(p_motivo,''))) > 4, 'Escribe el motivo de la anulación.');
  select * into m from movimientos where id = p_mov for update;
  perform _exigir(found and m.estado not in ('anulado','rechazado'), 'Este movimiento ya no está vigente.');
  perform _exigir(m.acta_id is null, 'Los ingresos de un acta no se anulan sueltos.');
  update cartola_lineas set movimiento_id = null where movimiento_id = p_mov;
  update aportes set anulado = true where movimiento_id = p_mov;
  update movimientos set estado = 'anulado', conciliado = false, anulado_por = p, anulado_at = now(), motivo_anulacion = trim(p_motivo) where id = p_mov;
end $$;

-- ---------- cartola y conciliación ----------
create or replace function public.importar_cartola(p_lineas jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare p uuid := _persona(); l jsonb; lote uuid := gen_random_uuid(); n int := 0; h text; k int;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero importa cartolas.');
  perform _exigir(jsonb_typeof(p_lineas) = 'array' and jsonb_array_length(p_lineas) <= 3000, 'Formato de cartola no válido.');
  for l in select * from jsonb_array_elements(p_lineas) loop
    perform _exigir((l->>'monto')::bigint <> 0 and (l->>'fecha')::date is not null, 'Línea de cartola sin fecha o monto.');
    h := encode(extensions.digest(concat_ws('|', l->>'fecha', l->>'descripcion', l->>'documento', l->>'monto', l->>'saldo', l->>'n'), 'sha256'), 'hex');
    insert into cartola_lineas (fecha, descripcion, documento, monto, saldo, huella, lote, importado_por)
    values ((l->>'fecha')::date, coalesce(nullif(trim(l->>'descripcion'),''), 'Sin descripción'), nullif(trim(l->>'documento'),''),
      (l->>'monto')::bigint, nullif(l->>'saldo','')::bigint, h, lote, p)
    on conflict (huella) do nothing;
    get diagnostics k = row_count; n := n + k;
  end loop;
  return n;
end $$;

create or replace function public.conciliar(p_mov uuid, p_linea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); m movimientos; l cartola_lineas;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero concilia.');
  select * into m from movimientos where id = p_mov for update;
  select * into l from cartola_lineas where id = p_linea for update;
  perform _exigir(m.id is not null and l.id is not null, 'Movimiento o línea no encontrados.');
  perform _exigir(m.estado in ('registrado','pendiente','aprobado'), 'Solo se concilian movimientos vigentes.');
  perform _exigir(l.movimiento_id is null and l.acta_id is null and not l.ignorada, 'Esa línea de la cartola ya está usada.');
  perform _exigir(not exists (select 1 from cartola_lineas where movimiento_id = p_mov), 'Ese movimiento ya está conciliado con otra línea.');
  perform _exigir(case when m.tipo = 'ingreso' then l.monto = m.monto else l.monto = -m.monto end, 'El monto de la cartola no coincide con el movimiento.');
  update cartola_lineas set movimiento_id = p_mov where id = p_linea;
  update movimientos set conciliado = true, conciliado_nota = null where id = p_mov;
end $$;

create or replace function public.desconciliar(p_mov uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_acta uuid;
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero concilia.');
  select acta_id into v_acta from movimientos where id = p_mov;
  if v_acta is not null and exists (select 1 from cartola_lineas where acta_id = v_acta) then
    update cartola_lineas set acta_id = null where acta_id = v_acta;
    update movimientos set conciliado = false, conciliado_nota = null where acta_id = v_acta;
    return;
  end if;
  update cartola_lineas set movimiento_id = null where movimiento_id = p_mov;
  update movimientos set conciliado = false, conciliado_nota = null where id = p_mov;
end $$;

-- Un depósito de acta aparece en la cartola como una sola línea por el total
create or replace function public.conciliar_acta(p_acta uuid, p_linea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l cartola_lineas; a actas; suma bigint;
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero concilia.');
  select * into a from actas where id = p_acta for update;
  select * into l from cartola_lineas where id = p_linea for update;
  perform _exigir(a.id is not null and a.estado = 'depositada', 'El acta debe estar depositada.');
  perform _exigir(l.id is not null and l.movimiento_id is null and l.acta_id is null and not l.ignorada, 'Esa línea de la cartola ya está usada.');
  select coalesce(sum(monto),0) into suma from movimientos where acta_id = p_acta and estado = 'registrado' and not conciliado;
  perform _exigir(suma > 0 and l.monto = suma, 'El monto de la línea no coincide con los ingresos del acta.');
  update cartola_lineas set acta_id = p_acta where id = p_linea;
  update movimientos set conciliado = true, conciliado_nota = 'Depósito del acta N° ' || a.numero || ' en una línea de cartola' where acta_id = p_acta and estado = 'registrado';
end $$;

create or replace function public.conciliar_sin_cartola(p_mov uuid, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero concilia.');
  perform _exigir(length(trim(coalesce(p_nota,''))) > 4, 'Explica por qué no aparece en la cartola (por ejemplo, pago en efectivo de caja chica).');
  perform _exigir(exists (select 1 from movimientos where id = p_mov and estado in ('registrado','aprobado') and medio = 'Efectivo'), 'Solo movimientos vigentes en efectivo se concilian sin cartola.');
  update movimientos set conciliado = true, conciliado_nota = trim(p_nota) where id = p_mov;
end $$;

create or replace function public.ignorar_linea(p_linea uuid, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero concilia.');
  perform _exigir(length(trim(coalesce(p_nota,''))) > 4, 'Explica por qué se ignora esta línea.');
  update cartola_lineas set ignorada = true, nota = trim(p_nota) where id = p_linea and movimiento_id is null and acta_id is null;
end $$;

-- ---------- rendiciones ----------
create or replace function public.crear_rendicion(p_fecha date, p_responsable uuid, p_proposito text, p_monto bigint, p_medio text) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); r uuid; m uuid;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero entrega fondos por rendir.');
  perform _exigir(exists (select 1 from personas where id = p_responsable and activo), 'Responsable no válido.');
  insert into rendiciones (fecha, responsable, proposito, monto, created_by) values (p_fecha, p_responsable, trim(p_proposito), p_monto, p) returning id into r;
  insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, beneficiario, solicitado_por, estado, rendicion_id, created_by)
  values ('egreso', p_fecha, p_monto, (select id from categorias where tipo='egreso' and nombre='Fondos por rendir'),
    'Fondo por rendir: ' || trim(p_proposito), p_medio, (select nombre from personas where id = p_responsable), p_responsable, 'pendiente', r, p)
  returning id into m;
  update rendiciones set movimiento_id = m where id = r;
  return r;
end $$;

create or replace function public.agregar_gasto(p_rend uuid, p_fecha date, p_desc text, p_monto bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); x rendiciones; g uuid;
begin
  select * into x from rendiciones where id = p_rend for update;
  perform _exigir(found and x.estado = 'abierta', 'La rendición no está abierta.');
  perform _exigir(p = x.responsable or tiene_rol('tesorero'), 'Solo el responsable o el tesorero agregan gastos.');
  perform _exigir(p_monto > 0, 'Monto no válido.');
  insert into rendicion_gastos (rendicion_id, fecha, descripcion, monto, created_by) values (p_rend, p_fecha, trim(p_desc), p_monto, p) returning id into g;
  return g;
end $$;

create or replace function public.presentar_rendicion(p_rend uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); x rendiciones;
begin
  select * into x from rendiciones where id = p_rend for update;
  perform _exigir(found and x.estado = 'abierta', 'La rendición no está abierta.');
  perform _exigir(p = x.responsable or tiene_rol('tesorero'), 'Solo el responsable o el tesorero la presentan.');
  perform _exigir(exists (select 1 from rendicion_gastos where rendicion_id = p_rend), 'Agrega al menos un gasto.');
  update rendiciones set estado = 'presentada', presentado_at = now() where id = p_rend;
end $$;

create or replace function public.cerrar_rendicion(p_rend uuid, p_aprobar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); x rendiciones; g bigint; dif bigint;
begin
  perform _exigir(tiene_rol('revisor'), 'Solo el pastor o revisor cierran rendiciones.');
  select * into x from rendiciones where id = p_rend for update;
  perform _exigir(found and x.estado = 'presentada', 'La rendición no está presentada.');
  perform _exigir(p <> x.responsable and p <> x.created_by, 'No puedes revisar una rendición propia o que entregaste.');
  if not p_aprobar then update rendiciones set estado = 'abierta' where id = p_rend; return; end if;
  select coalesce(sum(monto),0) into g from rendicion_gastos where rendicion_id = p_rend;
  dif := x.monto - g;
  if dif > 0 then
    insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, beneficiario, estado, rendicion_id, created_by)
    values ('ingreso', current_date, dif, (select id from categorias where tipo='ingreso' and nombre='Devolución de fondos'),
      'Devolución de fondo por rendir: ' || x.proposito, 'Efectivo', (select nombre from personas where id = x.responsable), 'registrado', p_rend, p);
  elsif dif < 0 then
    insert into movimientos (tipo, fecha, monto, categoria_id, descripcion, medio, beneficiario, solicitado_por, estado, rendicion_id, created_by)
    values ('egreso', current_date, -dif, (select id from categorias where tipo='egreso' and nombre='Fondos por rendir'),
      'Reembolso de rendición: ' || x.proposito, 'Transferencia', (select nombre from personas where id = x.responsable), x.responsable, 'pendiente', p_rend, p);
  end if;
  update rendiciones set estado = 'cerrada', cerrado_por = p, cerrado_at = now() where id = p_rend;
end $$;

-- ---------- aportantes y aportes (datos sensibles) ----------
create or replace function public.guardar_aportante(p_id uuid, p_nombre text, p_rut text, p_email text, p_telefono text,
  p_consentimiento boolean, p_fecha date, p_medio text, p_notas text, p_activo boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); r uuid;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero administra aportantes.');
  perform _exigir(coalesce(p_consentimiento, false), 'Para registrar a una persona se necesita su consentimiento (Ley 19.628).');
  perform _exigir(p_fecha is not null and length(trim(coalesce(p_medio,''))) > 2, 'Indica fecha y forma del consentimiento.');
  if p_id is null then
    insert into aportantes (nombre, rut, email, telefono, consentimiento, consentimiento_fecha, consentimiento_medio, notas, created_by)
    values (trim(p_nombre), normalizar_rut(nullif(p_rut,'')), nullif(trim(p_email),''), nullif(trim(p_telefono),''), true, p_fecha, trim(p_medio), nullif(trim(p_notas),''), p)
    returning id into r;
  else
    perform _exigir(not (select anonimizado from aportantes where id = p_id), 'Este registro fue anonimizado.');
    update aportantes set nombre = trim(p_nombre), rut = normalizar_rut(nullif(p_rut,'')), email = nullif(trim(p_email),''), telefono = nullif(trim(p_telefono),''),
      consentimiento = true, consentimiento_fecha = p_fecha, consentimiento_medio = trim(p_medio), notas = nullif(trim(p_notas),''), activo = p_activo
    where id = p_id returning id into r;
  end if;
  return r;
end $$;

create or replace function public.anonimizar_aportante(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero administra aportantes.');
  perform _exigir(length(trim(coalesce(p_motivo,''))) > 4, 'Indica el motivo (por ejemplo, solicitud del titular).');
  update aportantes set nombre = 'Aportante anonimizado', rut = null, email = null, telefono = null, notas = 'Anonimizado: ' || trim(p_motivo),
    anonimizado = true, activo = false where id = p_id;
end $$;

create or replace function public.registrar_aporte(p_aportante uuid, p_fecha date, p_monto bigint, p_tipo text, p_acta uuid default null, p_mov uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); r uuid; tope bigint; usado bigint;
begin
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero registra aportes identificados.');
  perform _exigir(exists (select 1 from aportantes where id = p_aportante and activo and consentimiento and not anonimizado), 'Aportante no válido o sin consentimiento.');
  perform _exigir(p_monto > 0, 'Monto no válido.');
  if p_acta is not null then
    select case p_tipo when 'diezmo' then diezmos when 'ofrenda' then ofrenda else especial end into tope from actas where id = p_acta;
    select coalesce(sum(monto),0) into usado from aportes where acta_id = p_acta and tipo = p_tipo and not anulado;
    perform _exigir(usado + p_monto <= tope, 'Los aportes identificados superan lo contado en el acta para ese concepto.');
  end if;
  if p_mov is not null then
    select monto into tope from movimientos where id = p_mov and tipo = 'ingreso' and estado = 'registrado';
    perform _exigir(tope is not null, 'El movimiento debe ser un ingreso vigente.');
    select coalesce(sum(monto),0) into usado from aportes where movimiento_id = p_mov and not anulado;
    perform _exigir(usado + p_monto <= tope, 'Los aportes superan el monto del movimiento.');
  end if;
  insert into aportes (aportante_id, fecha, monto, tipo, acta_id, movimiento_id, created_by)
  values (p_aportante, p_fecha, p_monto, p_tipo, p_acta, p_mov, p) returning id into r;
  return r;
end $$;

create or replace function public.anular_aporte(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero'), 'Solo el tesorero anula aportes.');
  update aportes set anulado = true where id = p_id;
end $$;

-- ---------- adjuntos ----------
create or replace function public.registrar_adjunto(p_entidad text, p_entidad_id uuid, p_path text, p_nombre text, p_mime text, p_bytes int) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := _persona(); r uuid;
begin
  perform _exigir(p_path like p_entidad || '/' || p_entidad_id::text || '/%', 'Ruta de archivo no válida.');
  perform _exigir(p_entidad <> 'aportante' or tiene_rol('tesorero'), 'Solo el tesorero adjunta documentos de aportantes.');
  perform _exigir(case p_entidad
    when 'acta' then exists (select 1 from actas where id = p_entidad_id)
    when 'deposito' then exists (select 1 from actas where id = p_entidad_id)
    when 'movimiento' then exists (select 1 from movimientos where id = p_entidad_id and estado <> 'anulado')
    when 'gasto' then exists (select 1 from rendicion_gastos where id = p_entidad_id)
    when 'aportante' then exists (select 1 from aportantes where id = p_entidad_id)
    else false end, 'El registro al que adjuntas no existe.');
  insert into adjuntos (entidad, entidad_id, path, nombre, mime, bytes, subido_por)
  values (p_entidad, p_entidad_id, p_path, left(p_nombre, 200), p_mime, p_bytes, p) returning id into r;
  return r;
end $$;

-- ---------- verificación de la bitácora ----------
create or replace function public.verificar_bitacora() returns table (registros bigint, intacta boolean, primer_error bigint)
language plpgsql security definer set search_path = public, extensions as $$
declare b bitacora; prev text := null; n bigint := 0; err bigint := null;
begin
  perform _persona();
  perform _exigir(tiene_rol('tesorero') or tiene_rol('revisor'), 'Solo tesorero o revisor verifican la bitácora.');
  for b in select * from bitacora order by id loop
    n := n + 1;
    if err is null and (b.hash_prev is distinct from prev or b.hash <> encode(extensions.digest(coalesce(prev,'') || '|' || to_char(b.ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || b.tabla || '|' || coalesce(b.registro,'') || '|' || b.accion || '|' || b.datos::text, 'sha256'), 'hex')) then
      err := b.id;
    end if;
    prev := b.hash;
  end loop;
  return query select n, err is null, err;
end $$;

-- ---------- permisos de ejecución ----------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public._bitacora(), public._inmutable(), public._proteger_campos(), public._firmar(uuid, uuid, text, uuid) from authenticated;

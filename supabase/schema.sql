-- =====================================================================
--  Tesorería IAR · esquema de base de datos (Supabase / Postgres 15+)
--  Ejecutar completo en: Supabase > SQL Editor > New query > Run.
--  Es seguro volver a ejecutarlo: crea lo que falta y reemplaza funciones.
--
--  Sigue el documento «Sistema de tesorería IAR — requerimientos»:
--   1. Nada se borra: se anula (con motivo y aprobación de otra persona) o
--      se corrige con un registro nuevo que apunta al original.
--   2. Los saldos se calculan desde los movimientos (vista v_asientos).
--   3. Sin respaldo no hay movimiento completo: queda en la lista de pendientes.
--   4. Cuatro ojos: quien registra no aprueba; nadie aprueba un pago a sí
--      mismo o a un familiar.
--   5. Dos fechas: la del hecho y la de registro (la pone el servidor).
--   6. El mes se cierra con sello (hash) y ya no cambia.
--   7. Un dato, un lugar: fondos, personas, categorías y compromisos en listas.
--  Requisitos de auditoría A1–A11 citados en los comentarios.
--
--  La app nunca escribe tablas directamente: todo pasa por funciones (RPC)
--  que validan rol, estado, período y separación de funciones.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- A8: la base trabaja en hora de Chile. Las horas se guardan siempre como instante exacto (timestamptz);
-- esto solo cambia cómo se muestran y cómo se corta una hora a fecha: un culto de las 13:00 se lee 13:00 -03,
-- en la app, en el panel de Supabase y en cualquier consulta, y no 16:00 UTC. El sello de la bitácora usa UTC
-- de forma explícita, así que no cambia. Vale para las conexiones nuevas.
do $$ begin execute format('alter database %I set timezone to %L', current_database(), 'America/Santiago'); end $$;
set timezone to 'America/Santiago';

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

-- Correo: minúsculas, un solo @, dominio con punto, sin espacios ni puntos seguidos (misma regla que web/validar.js)
create or replace function public.validar_email(e text) returns boolean
language sql immutable set search_path = public as $$
  select e is not null and char_length(e) between 6 and 254
     and e ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' and e !~ '\.\.' and e !~ '^\.' and e !~ '\.@'
$$;

-- Teléfono: se guarda solo con dígitos y el + inicial. Un número chileno escrito sin código de país queda con +56.
create or replace function public.normalizar_telefono(t text) returns text
language sql immutable set search_path = public as $$
  select case
    when t is null or regexp_replace(t, '[^0-9]', '', 'g') = '' then null
    when d ~ '^56[2-9][0-9]{8}$' then '+' || d            -- ya trae el 56
    when d ~ '^[2-9][0-9]{8}$' then '+56' || d             -- celular (9...) o fijo con código de área
    when trim(t) like '+%' then '+' || d                   -- otro país, escrito con +
    else d end
  from (select regexp_replace(t, '[^0-9]', '', 'g') as d) x
$$;

create or replace function public.validar_telefono(t text) returns boolean
language sql immutable set search_path = public as $$
  select t is not null and t ~ '^\+?[0-9]{8,15}$'
$$;

-- A8: la fecha "de hoy" es la de Chile según el reloj del servidor
create or replace function public._hoy() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'America/Santiago')::date $$;

create or replace function public._exigir(cond boolean, msg text) returns void
language plpgsql volatile set search_path = public as $$
begin if not coalesce(cond, false) then raise exception using message = msg, errcode = 'P0001'; end if; end $$;

-- ---------- tablas ----------
create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  iglesia text not null default 'Mi iglesia',
  rut text,
  fecha_inicio date,                                   -- desde cuándo el registro oficial es el del sistema
  plazo_registro_dias int not null default 7 check (plazo_registro_dias between 0 and 90),
  tope_sin_aprobacion bigint not null default 0 check (tope_sin_aprobacion >= 0),
  exigir_2fa boolean not null default false,
  dias_gracia_cierre int not null default 10 check (dias_gracia_cierre between 0 and 60),
  url_publica text,
  historia_cerrada boolean not null default false,
  inicializado boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict do nothing;
-- Estatuto, art. 26 b): el tesorero gira de la cuenta de la iglesia junto con el presidente. La base guarda quién es
-- y el acuerdo de asamblea que lo eligió. Las referencias a personas y acuerdos se agregan más abajo, cuando esas tablas existen.
alter table public.config add column if not exists presidente_id uuid;
alter table public.config add column if not exists presidente_acuerdo_id uuid;

-- A4: correlativos sin huecos, uno por tipo de documento
create table if not exists public.folios (
  serie text primary key,
  ultimo int not null default 0
);
insert into public.folios (serie) values ('movimiento'),('recibo'),('conteo'),('arqueo'),('bien') on conflict do nothing;

create table if not exists public.fondos (
  id serial primary key,
  clave text unique,
  nombre text not null unique check (length(trim(nombre)) > 1),
  permite_secretario boolean not null default false,   -- el secretario puede registrar en este fondo
  activo boolean not null default true
);
insert into public.fondos (clave, nombre, permite_secretario) values
  ('general','General',false),('templo','Compra del templo',false),('radial','Programas radiales',true)
on conflict do nothing;

create table if not exists public.personas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 1),
  tipo text not null default 'persona' check (tipo in ('persona','entidad')),
  rut text unique check (rut is null or public.validar_rut(rut)),
  email text unique check (email is null or (email = lower(email) and email like '%_@_%')),
  telefono text,
  user_id uuid unique,
  roles text[] not null default '{}'
    check (roles <@ array['admin','tesorero','contador','receptor','secretario','aprobador','revisor','aportante']),
  cargo text,
  directorio boolean not null default false,           -- integra el directorio
  familiar_directorio boolean not null default false,  -- es familiar directo de alguien del directorio
  familia_id uuid references public.personas(id),      -- mismo grupo familiar
  tope_aprobacion bigint check (tope_aprobacion is null or tope_aprobacion >= 0),
  consentimiento boolean not null default false,
  consentimiento_fecha date,
  consentimiento_medio text,
  anonimizado boolean not null default false,
  activo boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  -- Una persona puede quedar con el consentimiento pendiente: lo acepta ella misma al entrar por primera vez,
  -- o tesorería lo marca cuando la persona lo autoriza. Mientras tanto no recibe recibos ni compromisos.
  constraint ck_personas_consentimiento check (tipo = 'entidad' or anonimizado or not consentimiento or consentimiento_fecha is not null)
);
-- Nombre de una persona natural por partes. «nombre» sigue siendo el nombre completo que muestran las listas, los recibos y las vistas:
-- guardar_persona lo arma como nombres + apellido paterno + apellido materno. Una empresa o entidad solo lleva «nombre».
-- Las fichas anteriores a este cambio quedan con las partes vacías hasta que alguien las edite: no se separan solas, para no adivinar.
alter table public.personas add column if not exists nombres text;
alter table public.personas add column if not exists apellido_paterno text;
alter table public.personas add column if not exists apellido_materno text;
-- Cuándo se le envió el correo para crear su contraseña. Solo importa hasta que entra: después manda user_id.
alter table public.personas add column if not exists invitado_at timestamptz;
-- Antes la ficha de una persona exigía el consentimiento (regla sin nombre, personas_check).
alter table public.personas drop constraint if exists personas_check;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ck_personas_consentimiento' and conrelid = 'public.personas'::regclass) then
    alter table public.personas add constraint ck_personas_consentimiento
      check (tipo = 'entidad' or anonimizado or not consentimiento or consentimiento_fecha is not null);
  end if;
end $$;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ck_personas_partes' and conrelid = 'public.personas'::regclass) then
    alter table public.personas add constraint ck_personas_partes check (
      (nombres is null and apellido_paterno is null and apellido_materno is null)
      or (tipo = 'persona' and nombres is not null and apellido_paterno is not null
          and nombre = nombres || ' ' || apellido_paterno || coalesce(' ' || apellido_materno, '')));
  end if;
end $$;

create table if not exists public.custodias (
  id serial primary key,
  nombre text not null unique check (length(trim(nombre)) > 1),
  tipo text not null check (tipo in ('caja','cuenta_personal','cuenta_iglesia')),
  responsable_id uuid references public.personas(id),
  notas text,
  activo boolean not null default true
);

create table if not exists public.categorias (
  id serial primary key,
  clave text unique,
  tipo text not null check (tipo in ('ingreso','egreso')),
  nombre text not null check (length(trim(nombre)) > 1),
  entrega boolean not null default false,              -- entrega con destinatario: pide acuerdo y confirmación
  posible_renta boolean not null default false,
  activo boolean not null default true,
  unique (tipo, nombre)
);
insert into public.categorias (clave, tipo, nombre, entrega, posible_renta) values
 ('ofrenda_culto','ingreso','Ofrenda del culto',false,false),
 ('ofrenda_pastoral','ingreso','Ofrenda pastoral del primer domingo',false,false),
 ('ofrenda_amor','ingreso','Ofrenda de amor',false,false),
 ('cuota_templo','ingreso','Cuota del templo',false,false),
 ('aporte_templo','ingreso','Aporte al templo',false,false),
 ('aporte_radial','ingreso','Aporte a programas radiales',false,false),
 (null,'ingreso','Donaciones',false,false),
 (null,'ingreso','Arriendos y servicios cobrados',false,true),
 (null,'ingreso','Intereses',false,true),
 (null,'ingreso','Otros ingresos',false,false),
 ('saldo_apertura','ingreso','Saldo de apertura',false,false),
 (null,'egreso','Servicios básicos',false,false),
 (null,'egreso','Aseo',false,false),
 (null,'egreso','Plan telefónico',false,false),
 (null,'egreso','Aportes mensuales a ministerios',false,false),
 (null,'egreso','Santa cena',false,false),
 (null,'egreso','Audio y mantención',false,false),
 (null,'egreso','Actividades y aniversario',false,false),
 ('cuota_hipoteca','egreso','Cuota hipotecaria del templo',false,false),
 ('abono_prestamo','egreso','Abono a préstamo',false,false),
 ('entrega_pastoral','egreso','Entrega de ofrenda pastoral',true,false),
 ('entrega_amor','egreso','Entrega de ofrenda de amor',true,false),
 ('entrega_predicador','egreso','Ofrenda a predicador invitado',true,false),
 ('pago_radio','egreso','Pago a la radio',false,false),
 (null,'egreso','Reembolsos',false,false),
 (null,'egreso','Otros egresos',false,false)
on conflict do nothing;

create table if not exists public.acuerdos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  organo text not null check (organo in ('directorio','asamblea')),
  numero text,
  materia text not null check (length(trim(materia)) > 4),
  vigente_hasta date,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);

create table if not exists public.compromisos (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null references public.personas(id),
  fondo_id int not null references public.fondos(id),
  cuota bigint not null check (cuota > 0),
  periodicidad text not null check (periodicidad in ('mensual','quincenal','semanal','anual','unica')),
  inicio date not null,
  fin date,
  activo boolean not null default true,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  check (fin is null or fin >= inicio)
);

create table if not exists public.obligaciones (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('hipoteca','prestamo','otra')),
  nombre text not null check (length(trim(nombre)) > 2),       -- nombre público, sin datos personales
  acreedor text not null,
  persona_id uuid references public.personas(id),              -- si el acreedor es una persona (préstamo interno)
  documento text,
  fondo_id int not null references public.fondos(id),
  monto bigint not null check (monto > 0),
  inicio date not null,
  dia_pago int check (dia_pago between 1 and 28),
  notas text,
  activa boolean not null default true,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);
-- Estatuto, art. 22 d) y e): pedir un préstamo o constituir una hipoteca necesita acuerdo de la asamblea.
-- La deuda se enlaza al acuerdo; mientras no lo tenga aparece en los pendientes de cada mes (o con su justificación).
alter table public.obligaciones add column if not exists acuerdo_id uuid references public.acuerdos(id);
alter table public.obligaciones add column if not exists justificacion_acuerdo text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fk_config_presidente' and conrelid = 'public.config'::regclass) then
    alter table public.config add constraint fk_config_presidente foreign key (presidente_id) references public.personas(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'fk_config_presidente_acuerdo' and conrelid = 'public.config'::regclass) then
    alter table public.config add constraint fk_config_presidente_acuerdo foreign key (presidente_acuerdo_id) references public.acuerdos(id);
  end if;
end $$;

create table if not exists public.cuotas_obligacion (
  id uuid primary key default gen_random_uuid(),
  obligacion_id uuid not null references public.obligaciones(id),
  numero int not null check (numero > 0),
  vencimiento date not null,
  monto bigint not null check (monto > 0),
  capital bigint not null check (capital >= 0),
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  unique (obligacion_id, numero),
  check (capital <= monto)
);

-- Metas: cuánto falta para terminar de pagar una deuda o para juntar un monto en un fondo.
-- No guardan avance: avance_metas() lo calcula cada vez desde los movimientos vigentes (A7: todo saldo es una suma de movimientos).
--   deuda        -> apunta a una obligación; el total es su monto y el avance, el capital ya pagado.
--   recaudacion  -> apunta a un fondo; el total es «monto» y el avance, los ingresos vigentes del fondo desde «desde».
-- «visible» dice quién la ve (solo tesorería, también los miembros con usuario, o cualquiera con el enlace) y
-- «mostrar», qué ven quienes no son de tesorería: solo el porcentaje, o también los montos.
create table if not exists public.metas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,                                       -- nombre público, sin datos personales
  tipo text not null,
  obligacion_id uuid references public.obligaciones(id),
  fondo_id int references public.fondos(id),
  monto bigint,
  desde date,
  hasta date,                                                 -- fecha en que se quiere cumplir (opcional)
  mostrar text not null default 'ambos',
  visible text not null default 'tesoreria',
  activa boolean not null default true,
  notas text,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  constraint ck_metas_nombre check (length(trim(nombre)) > 2),
  constraint ck_metas_tipo check (tipo in ('deuda','recaudacion')),
  constraint ck_metas_mostrar check (mostrar in ('porcentaje','monto','ambos')),
  constraint ck_metas_visible check (visible in ('tesoreria','miembros','publico')),
  constraint ck_metas_forma check (
    (tipo = 'deuda' and obligacion_id is not null and fondo_id is null and monto is null and desde is null)
    or (tipo = 'recaudacion' and obligacion_id is null and fondo_id is not null and monto > 0 and desde is not null)),
  constraint ck_metas_fechas check (hasta is null or desde is null or hasta >= desde)
);
-- Una deuda tiene a lo más una meta activa.
create unique index if not exists uq_metas_obligacion_activa on public.metas (obligacion_id) where obligacion_id is not null and activa;
create index if not exists metas_fondo_idx on public.metas (fondo_id) where fondo_id is not null;


create table if not exists public.anulaciones (
  id uuid primary key default gen_random_uuid(),
  entidad text not null check (entidad in ('movimiento','recibo','conteo','arqueo')),
  registro uuid not null,
  motivo text not null check (length(trim(motivo)) >= 5),
  solicitado_por uuid not null references public.personas(id),
  solicitado_at timestamptz not null default now(),
  estado text not null default 'solicitada' check (estado in ('solicitada','aprobada','rechazada')),
  resuelto_por uuid references public.personas(id),
  resuelto_at timestamptz,
  nota text
);
create unique index if not exists anulaciones_pendiente_uq on public.anulaciones (entidad, registro) where estado = 'solicitada';

create table if not exists public.conteos (
  id uuid primary key default gen_random_uuid(),
  folio int not null unique,
  fecha date not null,
  reunion text not null check (length(trim(reunion)) > 2),
  hubo_ofrenda boolean not null default true,
  efectivo bigint not null default 0 check (efectivo >= 0),
  transferencias bigint not null default 0 check (transferencias >= 0),
  destino text not null default 'general' check (destino in ('general','pastoral','amor')),
  destinatario_id uuid references public.personas(id),
  fondo_id int not null references public.fondos(id),
  observaciones text,
  estado text not null default 'por_confirmar' check (estado in ('por_confirmar','confirmado','recibido','anulado')),
  contador1_id uuid not null references public.personas(id),
  contador1_at timestamptz not null default now(),
  contador2_id uuid references public.personas(id),
  contador2_at timestamptz,
  recibido_por uuid references public.personas(id),
  recibido_at timestamptz,
  anulacion_id uuid references public.anulaciones(id),
  registrado_at timestamptz not null default now(),
  tardio boolean not null default false,
  cliente_id uuid unique,
  check (hubo_ofrenda or efectivo + transferencias = 0),
  check (not hubo_ofrenda or efectivo + transferencias > 0),
  check (destino = 'general' or destinatario_id is not null),
  check (contador2_id is null or contador2_id <> contador1_id)
);
create unique index if not exists conteos_un_registro_por_culto on public.conteos (fecha, lower(reunion)) where estado <> 'anulado';

create table if not exists public.recibos (
  id uuid primary key default gen_random_uuid(),
  folio int not null unique,
  codigo text not null unique,
  persona_id uuid not null references public.personas(id),
  compromiso_id uuid references public.compromisos(id),
  clase text not null check (clase in ('cuota','aporte')),
  periodo_cuota text check (periodo_cuota is null or periodo_cuota ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  monto bigint not null check (monto > 0),
  medio text not null check (medio in ('efectivo','transferencia','deposito','cheque','otro')),
  fecha date not null,
  fondo_id int not null references public.fondos(id),
  custodia_id int not null references public.custodias(id),
  glosa text,
  estado text not null default 'vigente' check (estado in ('vigente','anulado')),
  anulacion_id uuid references public.anulaciones(id),
  receptor_id uuid not null references public.personas(id),
  registrado_at timestamptz not null default now(),
  capturado_at timestamptz,                            -- hora del teléfono al anotarlo (informativa)
  tardio boolean not null default false,
  enviado_at timestamptz,
  cliente_id uuid unique,
  check (clase = 'aporte' or (compromiso_id is not null and periodo_cuota is not null))
);

create table if not exists public.movimientos (
  id uuid primary key default gen_random_uuid(),
  folio int not null unique,
  fondo_id int not null references public.fondos(id),
  fondo_destino_id int references public.fondos(id),
  tipo text not null check (tipo in ('ingreso','egreso','traspaso','ajuste')),
  signo smallint check (signo in (-1, 1)),
  categoria_id int references public.categorias(id),
  monto bigint not null check (monto > 0),
  fecha date not null,                                 -- fecha del hecho
  registrado_at timestamptz not null default now(),    -- fecha de registro (servidor, no editable)
  tardio boolean not null default false,
  medio text not null check (medio in ('efectivo','transferencia','deposito','cheque','otro')),
  custodia_id int references public.custodias(id),
  custodia_destino_id int references public.custodias(id),
  persona_id uuid references public.personas(id),      -- beneficiario o pagador
  glosa text not null check (length(trim(glosa)) >= 3),
  origen text not null default 'manual' check (origen in ('manual','conteo','recibo','apertura','importado')),
  folio_original text,
  conteo_id uuid references public.conteos(id),
  recibo_id uuid references public.recibos(id),
  obligacion_id uuid references public.obligaciones(id),
  cuota_id uuid references public.cuotas_obligacion(id),
  acuerdo_id uuid references public.acuerdos(id),
  corrige_id uuid references public.movimientos(id),
  estado text not null check (estado in ('vigente','por_aprobar','rechazado','anulado')),
  requiere_aprobacion boolean not null default false,
  aprobado_por uuid references public.personas(id),
  aprobado_at timestamptz,
  nota_aprobacion text,
  anulacion_id uuid references public.anulaciones(id),
  entrega_estado text check (entrega_estado in ('por_confirmar','confirmada')),
  entrega_via text check (entrega_via in ('usuario','firma','foto','enlace')),
  entrega_token_hash text,
  entrega_confirmada_at timestamptz,
  entrega_confirmada_por uuid references public.personas(id),
  entrega_nota text,
  justificacion text,
  justificado_por uuid references public.personas(id),
  justificado_at timestamptz,
  conciliado boolean not null default false,
  conciliado_nota text,
  created_by uuid not null references public.personas(id),
  cliente_id uuid unique,
  check (tipo <> 'traspaso' or categoria_id is null),
  check (tipo <> 'ajuste' or signo is not null),
  check (origen in ('apertura','importado') or custodia_id is not null)
);

create table if not exists public.arqueos (
  id uuid primary key default gen_random_uuid(),
  folio int not null unique,
  fecha date not null,
  custodia_id int not null references public.custodias(id),
  contado bigint not null check (contado >= 0),
  saldo_calculado bigint not null,
  diferencia bigint generated always as (contado - saldo_calculado) stored,
  nota text,
  persona1_id uuid not null references public.personas(id),
  persona2_id uuid references public.personas(id),
  persona2_at timestamptz,
  estado text not null default 'por_confirmar' check (estado in ('por_confirmar','confirmado','anulado')),
  anulacion_id uuid references public.anulaciones(id),
  registrado_at timestamptz not null default now(),
  check (persona2_id is null or persona2_id <> persona1_id)
);

create table if not exists public.cierres (
  id uuid not null unique default gen_random_uuid(),
  periodo text primary key check (periodo ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  estado text not null check (estado in ('preparado','cerrado')),
  resumen jsonb not null,
  pendientes jsonb not null default '[]',
  sello text not null,
  preparado_por uuid not null references public.personas(id),
  preparado_at timestamptz not null default now(),
  cerrado_por uuid references public.personas(id),
  cerrado_at timestamptz,
  publicado boolean not null default false,
  publicado_at timestamptz
);

create table if not exists public.observaciones (
  id uuid primary key default gen_random_uuid(),
  entidad text not null check (entidad in ('movimiento','periodo','fondo','recibo','conteo','general')),
  referencia text,
  texto text not null check (length(trim(texto)) > 4),
  prioridad text not null default 'media' check (prioridad in ('alta','media','baja')),
  estado text not null default 'pendiente' check (estado in ('pendiente','aclarada','por_ajustar')),
  responsable_id uuid references public.personas(id),
  fecha_limite date,
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);

create table if not exists public.observacion_respuestas (
  id uuid primary key default gen_random_uuid(),
  observacion_id uuid not null references public.observaciones(id),
  texto text not null check (length(trim(texto)) > 1),
  estado_nuevo text check (estado_nuevo in ('pendiente','aclarada','por_ajustar')),
  autor_id uuid not null references public.personas(id),
  created_at timestamptz not null default now()
);

-- Consentimiento que da la propia persona en la app, con un botón, en su primer ingreso (Ley 19.628 y Ley 21.719).
-- Cada respuesta queda guardada y no se edita ni se borra: aceptar, no aceptar o retirar. Guarda la versión del aviso y la huella de su texto.
create table if not exists public.consentimientos (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null references public.personas(id),
  version text not null,
  texto_sha256 text not null constraint ck_consentimientos_huella check (texto_sha256 ~ '^[0-9a-f]{64}$'),
  decision text not null constraint ck_consentimientos_decision check (decision in ('acepta','rechaza','retira')),
  created_at timestamptz not null default now()
);

create table if not exists public.cartola_lineas (
  id uuid primary key default gen_random_uuid(),
  custodia_id int not null references public.custodias(id),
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

-- A6: de cada archivo se guarda su huella y la fecha de carga; nunca se reemplaza
create table if not exists public.adjuntos (
  id uuid primary key default gen_random_uuid(),
  entidad text not null check (entidad in ('movimiento','recibo','conteo','acuerdo','arqueo','cierre','obligacion','persona','observacion')),
  entidad_id uuid not null,
  path text not null unique,
  nombre text not null,
  mime text,
  bytes int,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  tipo_doc text not null default 'otro' check (tipo_doc in ('boleta','factura','recibo','comprobante_transferencia','acta','firma','recibo_firmado','certificado','cartola','foto','otro')),
  numero text,
  emisor text,
  fecha_doc date,
  subido_por uuid not null references public.personas(id),
  subido_at timestamptz not null default now()
);

-- A1, A2: bitácora encadenada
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

create index if not exists movimientos_fecha_idx on public.movimientos (fecha);
create index if not exists movimientos_recibo_idx on public.movimientos (recibo_id);
create index if not exists movimientos_conteo_idx on public.movimientos (conteo_id);
create index if not exists recibos_persona_idx on public.recibos (persona_id, fecha);
create index if not exists adjuntos_entidad_idx on public.adjuntos (entidad, entidad_id);
create index if not exists bitacora_registro_idx on public.bitacora (tabla, registro, id);
create index if not exists cuotas_venc_idx on public.cuotas_obligacion (vencimiento);
-- Claves foráneas por las que se filtra o se une (saldos por fondo y custodia, estado de cuenta, cuotas, conciliación).
-- Las columnas de «quién lo hizo» (created_by, aprobado_por…) no llevan índice: no se consulta por ellas y cada índice encarece la escritura.
create index if not exists movimientos_fondo_fecha_idx on public.movimientos (fondo_id, fecha);
create index if not exists movimientos_custodia_fecha_idx on public.movimientos (custodia_id, fecha);
create index if not exists movimientos_categoria_idx on public.movimientos (categoria_id);
create index if not exists movimientos_persona_idx on public.movimientos (persona_id) where persona_id is not null;
create index if not exists movimientos_obligacion_idx on public.movimientos (obligacion_id) where obligacion_id is not null;
create index if not exists movimientos_cuota_idx on public.movimientos (cuota_id) where cuota_id is not null;
create index if not exists movimientos_corrige_idx on public.movimientos (corrige_id) where corrige_id is not null;
create index if not exists movimientos_acuerdo_idx on public.movimientos (acuerdo_id) where acuerdo_id is not null;
create index if not exists movimientos_por_aprobar_idx on public.movimientos (fecha) where estado = 'por_aprobar';
create index if not exists recibos_compromiso_idx on public.recibos (compromiso_id) where compromiso_id is not null;
create index if not exists recibos_fondo_idx on public.recibos (fondo_id, fecha);
create index if not exists compromisos_persona_idx on public.compromisos (persona_id);
create index if not exists conteos_fecha_idx on public.conteos (fecha);
create index if not exists arqueos_custodia_idx on public.arqueos (custodia_id, fecha);
create index if not exists cartola_custodia_idx on public.cartola_lineas (custodia_id, fecha);
create index if not exists obs_respuestas_obs_idx on public.observacion_respuestas (observacion_id);
create index if not exists consentimientos_persona_idx on public.consentimientos (persona_id, created_at);
create index if not exists personas_familia_idx on public.personas (familia_id) where familia_id is not null;

-- ---------- inventario (estatuto, art. 26 e) ----------
-- Los bienes de la iglesia: qué es, dónde está, quién lo tiene y en qué estado. Nada se borra: un bien que se
-- pierde, se vende o se bota se da de baja con fecha y motivo. El folio (B-1, B-2…) sirve para etiquetarlo.
create table if not exists public.bienes (
  id uuid primary key default gen_random_uuid(),
  folio int not null,
  nombre text not null,
  categoria text not null default 'otro',
  cantidad int not null default 1,
  ubicacion text,
  responsable_id uuid references public.personas(id),
  fecha_adquisicion date,
  valor bigint,                                               -- valor de compra o estimado del total, en pesos (opcional)
  origen text not null default 'compra',
  movimiento_id uuid references public.movimientos(id),       -- el gasto con que se pagó, si está en el libro
  estado text not null default 'bueno',
  notas text,
  baja_fecha date,
  baja_motivo text,
  baja_por uuid references public.personas(id),
  created_by uuid not null references public.personas(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ck_bienes_nombre check (length(trim(nombre)) > 2),
  constraint ck_bienes_categoria check (categoria in ('mobiliario','sonido','instrumento','computacion','cocina','vehiculo','inmueble','otro')),
  constraint ck_bienes_cantidad check (cantidad between 1 and 100000),
  constraint ck_bienes_valor check (valor is null or valor >= 0),
  constraint ck_bienes_origen check (origen in ('compra','donacion','otro')),
  constraint ck_bienes_estado check (estado in ('bueno','regular','malo')),
  constraint ck_bienes_pago check (movimiento_id is null or origen = 'compra'),
  constraint ck_bienes_baja check ((baja_fecha is null) = (baja_motivo is null) and (baja_fecha is null) = (baja_por is null)),
  constraint ck_bienes_baja_fecha check (baja_fecha is null or fecha_adquisicion is null or baja_fecha >= fecha_adquisicion)
);
create unique index if not exists uq_bienes_folio on public.bienes (folio);
create index if not exists bienes_movimiento_idx on public.bienes (movimiento_id) where movimiento_id is not null;
create index if not exists bienes_responsable_idx on public.bienes (responsable_id) where responsable_id is not null;

-- ---------- límites de largo, de monto y de fecha (defensa en profundidad) ----------
-- La app valida antes de enviar (web/validar.js usa los mismos límites) y las funciones responden con un mensaje claro.
-- Estas reglas son la última barrera: la tabla rechaza textos desmedidos, montos con ceros de más y fechas con el año mal escrito.
-- Se agregan una sola vez. Si una instalación antigua ya tiene filas fuera de rango, la regla rige para lo nuevo y se avisa.
do $$
declare r record; n text;
begin
  for r in select * from (values
    ('config','iglesia','largo','120'), ('config','url_publica','largo','200'),
    ('fondos','nombre','largo','60'), ('categorias','nombre','largo','80'),
    ('personas','nombre','largo','120'), ('personas','email','largo','254'), ('personas','telefono','largo','20'),
    ('personas','cargo','largo','80'), ('personas','consentimiento_medio','largo','120'), ('consentimientos','version','largo','20'),
    ('personas','nombres','largo','60'), ('personas','apellido_paterno','largo','40'), ('personas','apellido_materno','largo','40'),
    ('metas','nombre','largo','120'), ('metas','notas','largo','500'),
    ('bienes','nombre','largo','120'), ('bienes','ubicacion','largo','120'), ('bienes','notas','largo','1000'), ('bienes','baja_motivo','largo','500'),
    ('custodias','nombre','largo','80'), ('custodias','notas','largo','500'),
    ('acuerdos','numero','largo','40'), ('acuerdos','materia','largo','500'),
    ('obligaciones','nombre','largo','120'), ('obligaciones','acreedor','largo','120'), ('obligaciones','documento','largo','120'), ('obligaciones','notas','largo','1000'), ('obligaciones','justificacion_acuerdo','largo','500'),
    ('anulaciones','motivo','largo','500'), ('anulaciones','nota','largo','500'),
    ('conteos','reunion','largo','80'), ('conteos','observaciones','largo','500'),
    ('recibos','glosa','largo','300'),
    ('movimientos','glosa','largo','300'), ('movimientos','folio_original','largo','40'), ('movimientos','nota_aprobacion','largo','500'),
    ('movimientos','entrega_nota','largo','500'), ('movimientos','justificacion','largo','500'), ('movimientos','conciliado_nota','largo','500'),
    ('arqueos','nota','largo','500'),
    ('observaciones','referencia','largo','120'), ('observaciones','texto','largo','2000'), ('observacion_respuestas','texto','largo','2000'),
    ('cartola_lineas','descripcion','largo','500'), ('cartola_lineas','documento','largo','120'), ('cartola_lineas','nota','largo','500'),
    ('adjuntos','nombre','largo','255'), ('adjuntos','numero','largo','60'), ('adjuntos','emisor','largo','120'), ('adjuntos','path','largo','400'),
    ('movimientos','monto','tope','99999999999'), ('recibos','monto','tope','99999999999'), ('conteos','efectivo','tope','99999999999'),
    ('conteos','transferencias','tope','99999999999'), ('arqueos','contado','tope','99999999999'), ('compromisos','cuota','tope','99999999999'),
    ('obligaciones','monto','tope','99999999999'), ('cuotas_obligacion','monto','tope','99999999999'),
    ('config','tope_sin_aprobacion','tope','99999999999'), ('personas','tope_aprobacion','tope','99999999999'), ('metas','monto','tope','99999999999'), ('bienes','valor','tope','99999999999'),
    ('movimientos','fecha','rango',''), ('recibos','fecha','rango',''), ('conteos','fecha','rango',''), ('arqueos','fecha','rango',''),
    ('acuerdos','fecha','rango',''), ('compromisos','inicio','rango',''), ('obligaciones','inicio','rango',''), ('cuotas_obligacion','vencimiento','rango',''),
    ('metas','desde','rango',''), ('metas','hasta','rango',''), ('bienes','fecha_adquisicion','rango',''), ('bienes','baja_fecha','rango','')
  ) as v(tabla, col, regla, valor) loop
    n := format('ck_%s_%s_%s', r.tabla, r.col, r.regla);
    if not exists (select 1 from pg_constraint where conname = n and conrelid = format('public.%I', r.tabla)::regclass) then
      execute format('alter table public.%I add constraint %I check (%s) not valid', r.tabla, n, case r.regla
        when 'largo' then format('char_length(%I) <= %s', r.col, r.valor)
        when 'tope' then format('%I <= %s', r.col, r.valor)
        else format('%I between date ''2000-01-01'' and date ''2100-12-31''', r.col) end);
    end if;
    begin
      execute format('alter table public.%I validate constraint %I', r.tabla, n);
    exception when check_violation then
      raise notice 'Hay filas antiguas fuera de la regla % (%.%): se aplica solo a lo que se registre desde ahora.', n, r.tabla, r.col;
    end;
  end loop;
end $$;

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

-- Personal de tesorería, directorio y comisión: todos menos el aportante que solo ve lo suyo
create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personas where user_id = auth.uid() and activo
                 and roles && array['admin','tesorero','contador','receptor','secretario','aprobador','revisor'])
$$;

-- S8: un conteo por confirmar es ciego para todos menos quien lo registró (también en la bitácora)
create or replace function public._conteo_oculto(p_registro text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conteos c where c.id::text = p_registro and c.estado = 'por_confirmar'
                 and c.contador1_id is distinct from (select id from personas where user_id = auth.uid() and activo))
$$;

-- S9: el libro, los saldos y las fichas de personas: todo el equipo menos quien solo cuenta ofrendas
create or replace function public.ve_tesoreria() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personas where user_id = auth.uid() and activo
                 and roles && array['admin','tesorero','receptor','secretario','aprobador','revisor'])
$$;

-- Aportes individuales: solo quien los registra, quien aprueba y la comisión revisora
create or replace function public.ve_aportes() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personas where user_id = auth.uid() and activo
                 and roles && array['tesorero','receptor','aprobador','revisor'])
$$;

create or replace function public.ve_bitacora() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personas where user_id = auth.uid() and activo
                 and roles && array['admin','tesorero','aprobador','revisor'])
$$;

-- Devuelve la persona que actúa, exigiendo uno de los roles y, si está activado, segundo factor
create or replace function public._actor(p_roles text[], p_mfa boolean default true) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare p personas; c config;
begin
  select * into p from personas where user_id = auth.uid() and activo;
  if not found then raise exception using message = 'Tu usuario no está habilitado en la tesorería.', errcode = 'P0001'; end if;
  if p_roles is not null and not (p.roles && p_roles) then
    raise exception using message = 'Esta acción corresponde a: ' || array_to_string(p_roles, ', ') || '.', errcode = 'P0001';
  end if;
  select * into c from config;
  if p_mfa and c.exigir_2fa and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception using message = 'Esta acción exige segundo factor. Actívalo en Mi cuenta y vuelve a entrar.', errcode = 'P0001';
  end if;
  return p.id;
end $$;

create or replace function public._familia(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and (a = b or exists (
    select 1 from personas pa, personas pb where pa.id = a and pb.id = b
      and coalesce(pa.familia_id, pa.id) = coalesce(pb.familia_id, pb.id)))
$$;

create or replace function public._vinculado(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select directorio or familiar_directorio from personas where id = p), false)
$$;

create or replace function public._folio(s text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  update folios set ultimo = ultimo + 1 where serie = s returning ultimo into n;  -- bloquea la fila: sin huecos (A4)
  if n is null then raise exception 'Serie de folio desconocida: %', s; end if;
  return n;
end $$;

create or replace function public._mes_cerrado(d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cierres where periodo = to_char(d, 'YYYY-MM') and estado = 'cerrado')
$$;

create or replace function public._exigir_periodo(d date) returns void
language plpgsql stable security definer set search_path = public as $$
declare c config;
begin
  select * into c from config;
  perform _exigir(c.fecha_inicio is not null, 'Falta fijar la fecha de inicio del sistema en Configuración.');
  perform _exigir(d <= _hoy(), 'La fecha del hecho no puede ser futura.');
  perform _exigir(d >= c.fecha_inicio, 'La fecha ' || to_char(d, 'DD-MM-YYYY') || ' es anterior al inicio del registro oficial (' || to_char(c.fecha_inicio, 'DD-MM-YYYY') || ').');
  perform _exigir(not _mes_cerrado(d), 'El mes ' || to_char(d, 'MM-YYYY') || ' está cerrado. Registra un ajuste con fecha del mes abierto que apunte al registro original.');
end $$;

-- ---------- bitácora encadenada (A1, A2) ----------
create or replace function public._encadenar(p_accion text, p_tabla text, p_registro text, p_datos jsonb, p_restringido boolean)
returns void language plpgsql security definer set search_path = public, extensions set "TimeZone" = 'UTC' as $$
declare prev text; h text; t timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(7311);
  select hash into prev from bitacora order by id desc limit 1;
  h := encode(extensions.digest(coalesce(prev, '') || '|' || to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || p_tabla || '|' || coalesce(p_registro, '') || '|' || p_accion || '|' || coalesce(p_datos::text, ''), 'sha256'), 'hex');
  insert into bitacora (ts, user_id, persona_id, accion, tabla, registro, datos, restringido, hash_prev, hash)
  values (t, auth.uid(), mi_persona(), p_accion, p_tabla, p_registro, p_datos, p_restringido, prev, h);
end $$;

create or replace function public._bitacora() returns trigger
language plpgsql security definer set search_path = public set "TimeZone" = 'UTC' as $$
declare d jsonb; k text; n jsonb := to_jsonb(new); o jsonb;
begin
  if TG_OP = 'INSERT' then
    d := n;
  else
    o := to_jsonb(old); d := '{}'::jsonb;
    for k in select jsonb_object_keys(n) loop
      if (n -> k) is distinct from (o -> k) then
        d := d || jsonb_build_object(k, jsonb_build_array(o -> k, n -> k));   -- valor anterior y nuevo
      end if;
    end loop;
    if d = '{}'::jsonb then return new; end if;
  end if;
  -- La cartola también es reservada: el banco dice quién transfirió, y eso es un aporte con nombre.
  perform _encadenar(TG_OP, TG_TABLE_NAME, coalesce(n ->> 'id', n ->> 'serie'), d, TG_TABLE_NAME in ('recibos','compromisos','cartola_lineas'));
  return new;
end $$;

create or replace function public._inmutable() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception using message = 'Este registro no se puede ' || case TG_OP when 'DELETE' then 'borrar' when 'TRUNCATE' then 'vaciar' else 'modificar' end || '. Anúlalo con un motivo.', errcode = 'P0001';
end $$;

-- Solo las columnas que se pasan como argumento pueden cambiar
create or replace function public._proteger() returns trigger
language plpgsql set search_path = public as $$
begin
  if (to_jsonb(old) - TG_ARGV) is distinct from (to_jsonb(new) - TG_ARGV) then
    if TG_TABLE_NAME = 'movimientos' then
      raise exception using message = 'El monto, la fecha, el fondo, la categoría o la custodia de un movimiento no se pueden cambiar. Anúlalo y regístralo de nuevo: ambos pasos quedan en la bitácora.', errcode = 'P0001';
    end if;
    raise exception using message = 'Este registro no se puede modificar. Anúlalo y regístralo de nuevo.', errcode = 'P0001';
  end if;
  return new;
end $$;

-- Control de período sobre movimientos (principio 6 y carga histórica)
create or replace function public._control_periodo() returns trigger
language plpgsql security definer set search_path = public as $$
declare c config;
begin
  select * into c from config;
  if TG_OP = 'INSERT' then
    if new.origen in ('importado','apertura') then
      perform _exigir(not c.historia_cerrada, 'La carga histórica ya se cerró.');
      perform _exigir(c.fecha_inicio is not null and new.fecha < c.fecha_inicio, 'La historia importada y los saldos de apertura deben tener fecha anterior al inicio del sistema.');
    else
      perform _exigir_periodo(new.fecha);
    end if;
  else
    if old.acuerdo_id is not null and new.acuerdo_id is distinct from old.acuerdo_id then
      raise exception using message = 'El acuerdo de un movimiento no se puede cambiar.', errcode = 'P0001';
    end if;
    if (old.estado, old.aprobado_por) is distinct from (new.estado, new.aprobado_por) then
      perform _exigir(not _mes_cerrado(old.fecha), 'El mes ' || to_char(old.fecha, 'MM-YYYY') || ' está cerrado. Registra un ajuste con fecha del mes abierto que apunte al registro original.');
      perform _exigir(old.origen not in ('importado','apertura'), 'La historia importada no se modifica.');
    end if;
  end if;
  return new;
end $$;

create or replace function public._proteger_cierre() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.estado = 'cerrado' and (to_jsonb(old) - array['publicado','publicado_at']) is distinct from (to_jsonb(new) - array['publicado','publicado_at']) then
    raise exception using message = 'Un mes cerrado ya no cambia.', errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['config','fondos','personas','custodias','categorias','acuerdos','compromisos','obligaciones','cuotas_obligacion',
                           'anulaciones','conteos','recibos','movimientos','arqueos','cierres','observaciones','observacion_respuestas',
                           'cartola_lineas','adjuntos','metas','consentimientos','bienes'] loop
    execute format('drop trigger if exists bitacora_trg on public.%I', t);
    execute format('create trigger bitacora_trg after insert or update on public.%I for each row execute function public._bitacora()', t);
    execute format('drop trigger if exists no_borrar_trg on public.%I', t);
    execute format('create trigger no_borrar_trg before delete on public.%I for each row execute function public._inmutable()', t);
    execute format('drop trigger if exists no_vaciar_trg on public.%I', t);
    execute format('create trigger no_vaciar_trg before truncate on public.%I for each statement execute function public._inmutable()', t);
  end loop;
  foreach t in array array['bitacora','folios'] loop
    execute format('drop trigger if exists no_borrar_trg on public.%I', t);
    execute format('create trigger no_borrar_trg before delete on public.%I for each row execute function public._inmutable()', t);
    execute format('drop trigger if exists no_vaciar_trg on public.%I', t);
    execute format('create trigger no_vaciar_trg before truncate on public.%I for each statement execute function public._inmutable()', t);
  end loop;
end $$;
drop trigger if exists bitacora_inmutable on public.bitacora;
create trigger bitacora_inmutable before update on public.bitacora for each row execute function public._inmutable();
drop trigger if exists no_modificar_trg on public.consentimientos;
create trigger no_modificar_trg before update on public.consentimientos for each row execute function public._inmutable();

drop trigger if exists proteger_trg on public.movimientos;
create trigger proteger_trg before update on public.movimientos for each row execute function public._proteger(
  'estado','aprobado_por','aprobado_at','nota_aprobacion','anulacion_id','acuerdo_id','entrega_estado','entrega_via','entrega_token_hash',
  'entrega_confirmada_at','entrega_confirmada_por','entrega_nota','justificacion','justificado_por','justificado_at','conciliado','conciliado_nota');
drop trigger if exists periodo_trg on public.movimientos;
create trigger periodo_trg before insert or update on public.movimientos for each row execute function public._control_periodo();
drop trigger if exists proteger_trg on public.recibos;
create trigger proteger_trg before update on public.recibos for each row execute function public._proteger('estado','anulacion_id','enviado_at');
drop trigger if exists proteger_trg on public.conteos;
create trigger proteger_trg before update on public.conteos for each row execute function public._proteger('estado','contador2_id','contador2_at','recibido_por','recibido_at','anulacion_id');
drop trigger if exists proteger_trg on public.arqueos;
create trigger proteger_trg before update on public.arqueos for each row execute function public._proteger('estado','persona2_id','persona2_at','anulacion_id','diferencia');
drop trigger if exists proteger_trg on public.anulaciones;
create trigger proteger_trg before update on public.anulaciones for each row execute function public._proteger('estado','resuelto_por','resuelto_at','nota');
drop trigger if exists proteger_trg on public.observaciones;
create trigger proteger_trg before update on public.observaciones for each row execute function public._proteger('estado','responsable_id','fecha_limite');
do $$
declare t text;
begin
  foreach t in array array['acuerdos','cuotas_obligacion','adjuntos','observacion_respuestas'] loop
    execute format('drop trigger if exists proteger_trg on public.%I', t);
    execute format('create trigger proteger_trg before update on public.%I for each row execute function public._proteger()', t);
  end loop;
end $$;
drop trigger if exists proteger_trg on public.cierres;
create trigger proteger_trg before update on public.cierres for each row execute function public._proteger_cierre();

-- ---------- vistas de cálculo (A7: todo saldo es una suma de movimientos) ----------
create or replace view public.v_asientos with (security_invoker = true) as
  select m.id as movimiento_id, m.folio, m.fecha, m.tipo, m.fondo_id, m.custodia_id, m.categoria_id, m.estado,
         case m.tipo when 'ingreso' then m.monto when 'egreso' then -m.monto when 'ajuste' then m.signo * m.monto else -m.monto end as importe
    from public.movimientos m where m.estado in ('vigente','por_aprobar')
  union all
  select m.id, m.folio, m.fecha, m.tipo, coalesce(m.fondo_destino_id, m.fondo_id), coalesce(m.custodia_destino_id, m.custodia_id), null, m.estado, m.monto
    from public.movimientos m where m.tipo = 'traspaso' and m.estado in ('vigente','por_aprobar');

create or replace view public.v_cuotas with (security_invoker = true) as
  select c.*, o.nombre as obligacion, o.tipo as obligacion_tipo,
         coalesce((select sum(m.monto) from public.movimientos m where m.cuota_id = c.id and m.estado in ('vigente','por_aprobar')), 0) as pagado
    from public.cuotas_obligacion c join public.obligaciones o on o.id = c.obligacion_id;

create or replace function public._saldo_obligacion(p uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select o.monto
       - coalesce((select sum(c.capital) from v_cuotas c where c.obligacion_id = o.id and c.pagado >= c.monto), 0)
       - coalesce((select sum(m.monto) from movimientos m where m.obligacion_id = o.id and m.cuota_id is null and m.estado in ('vigente','por_aprobar')), 0)
  from obligaciones o where o.id = p
$$;

create or replace function public._tiene_respaldo(m movimientos) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(m.tipo in ('traspaso','ajuste') or m.origen in ('importado','apertura')
      or m.entrega_estado is not distinct from 'confirmada'
      or exists (select 1 from adjuntos a where a.entidad = 'movimiento' and a.entidad_id = m.id)
      or (m.origen = 'conteo' and m.tipo = 'ingreso' and (m.medio = 'efectivo' or exists (select 1 from adjuntos a where a.entidad = 'conteo' and a.entidad_id = m.conteo_id)))
      or (m.origen = 'recibo' and (m.medio = 'efectivo' or exists (select 1 from adjuntos a where a.entidad = 'recibo' and a.entidad_id = m.recibo_id))), false)
$$;

create or replace view public.v_movimientos with (security_invoker = true) as
  select m.*, f.nombre as fondo, fd.nombre as fondo_destino, c.nombre as categoria, cu.nombre as custodia, cd.nombre as custodia_destino,
         p.nombre as persona, r.nombre as registrado_por, a.nombre as aprobador,
         public._tiene_respaldo(m) as con_respaldo,
         (select count(*) from public.adjuntos x where x.entidad = 'movimiento' and x.entidad_id = m.id) as adjuntos,
         to_char(m.fecha, 'YYYY-MM') as periodo
    from public.movimientos m
    join public.fondos f on f.id = m.fondo_id
    left join public.fondos fd on fd.id = m.fondo_destino_id
    left join public.categorias c on c.id = m.categoria_id
    left join public.custodias cu on cu.id = m.custodia_id
    left join public.custodias cd on cd.id = m.custodia_destino_id
    left join public.personas p on p.id = m.persona_id
    left join public.personas r on r.id = m.created_by
    left join public.personas a on a.id = m.aprobado_por;

-- ---------- seguridad a nivel de fila (la app solo lee) ----------
-- Cada función de rol va dentro de (select ...): Postgres la evalúa una vez por consulta y no una vez por fila.
do $$
declare t text;
begin
  foreach t in array array['config','folios','fondos','personas','custodias','categorias','acuerdos','compromisos','obligaciones','cuotas_obligacion',
                           'anulaciones','conteos','recibos','movimientos','arqueos','cierres','observaciones','observacion_respuestas',
                           'cartola_lineas','adjuntos','bitacora','metas','consentimientos','bienes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists leer on public.%I', t);
  end loop;
  foreach t in array array['config','fondos','custodias','categorias'] loop
    execute format('create policy leer on public.%I for select to authenticated using ((select public.es_miembro()))', t);
  end loop;
  foreach t in array array['folios','acuerdos','obligaciones','cuotas_obligacion','movimientos','arqueos','cierres',
                           'observaciones','observacion_respuestas','metas','bienes'] loop
    execute format('create policy leer on public.%I for select to authenticated using ((select public.ve_tesoreria()))', t);
  end loop;
end $$;
-- S8: los montos de un conteo por confirmar solo los ve quien lo registró; el resto lo ve sin montos con conteos_por_confirmar()
create policy leer on public.conteos for select to authenticated
  using ((select public.es_staff()) and (estado <> 'por_confirmar' or contador1_id = (select public.mi_persona())));
create policy leer on public.anulaciones for select to authenticated using ((select public.ve_tesoreria()) or ((select public.es_staff()) and entidad = 'conteo'));
create policy leer on public.personas for select to authenticated using ((select public.ve_tesoreria()) or user_id = (select auth.uid()));
-- Cada persona ve sus respuestas; tesorería ve las de todos para saber quién aceptó, no aceptó o retiró su consentimiento.
create policy leer on public.consentimientos for select to authenticated using ((select public.ve_tesoreria()) or persona_id = (select public.mi_persona()));
create policy leer on public.compromisos for select to authenticated using ((select public.ve_aportes()) or persona_id = (select public.mi_persona()));
-- La cartola trae el nombre de quien transfirió (Mercado Pago lo entrega): la ve quien ve los aportes con nombre, no todo el equipo.
create policy leer on public.cartola_lineas for select to authenticated using ((select public.ve_aportes()));
create policy leer on public.recibos for select to authenticated using ((select public.ve_aportes()) or persona_id = (select public.mi_persona()));
create policy leer on public.adjuntos for select to authenticated
  using (((select public.ve_tesoreria()) or ((select public.es_staff()) and entidad = 'conteo')) and (entidad not in ('recibo','persona') or (select public.ve_aportes())));
create policy leer on public.bitacora for select to authenticated
  using ((select public.ve_bitacora()) and (not restringido or (select public.ve_aportes()))
         and not (tabla = 'conteos' and public._conteo_oculto(registro)));
revoke all on public.v_asientos, public.v_cuotas, public.v_movimientos from anon, authenticated;
grant select on public.v_asientos, public.v_cuotas, public.v_movimientos to authenticated;
-- Supabase entrega por defecto todos los permisos sobre lo que se crea en public. La app solo lee: las secuencias las usan las funciones de la base.
revoke all on all sequences in schema public from anon, authenticated;

-- ---------- archivos (Storage): se agregan, nunca se reemplazan ni borran (A6) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('respaldos', 'respaldos', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
drop policy if exists respaldos_subir on storage.objects;
create policy respaldos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'respaldos' and (select public.es_staff())
              and (split_part(name, '/', 1) not in ('recibo','persona') or (select public.ve_aportes())));
drop policy if exists respaldos_leer on storage.objects;
create policy respaldos_leer on storage.objects for select to authenticated
  using (bucket_id = 'respaldos' and ((select public.ve_tesoreria()) or ((select public.es_staff()) and split_part(name, '/', 1) = 'conteo'))
         and (split_part(name, '/', 1) not in ('recibo','persona') or (select public.ve_aportes())));

-- =====================================================================
--  FUNCIONES (RPC) · la única forma de escribir
-- =====================================================================

-- ---------- puesta en marcha y usuarios ----------
create or replace function public.inicializar(p_nombre text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r uuid; e text := lower(auth.jwt() ->> 'email');
begin
  perform _exigir(auth.uid() is not null, 'Debes iniciar sesión.');
  perform pg_advisory_xact_lock(7312);
  perform _exigir(not (select inicializado from config), 'La tesorería ya fue inicializada.');
  -- S4: el primer usuario administra y revisa; el rol de tesorero se asigna a quien asuma la tesorería
  insert into personas (nombre, email, user_id, roles, cargo, consentimiento, consentimiento_fecha, consentimiento_medio)
  values (trim(p_nombre), e, auth.uid(), array['admin','revisor'], 'Administrador técnico', true, _hoy(), 'Usuario propio')
  returning id into r;
  update config set inicializado = true, updated_at = now() where id = 1;
  return r;
end $$;

create or replace function public.vincular_usuario() returns uuid
language plpgsql security definer set search_path = public as $$
declare r uuid; e text := lower(auth.jwt() ->> 'email');
begin
  select id into r from personas where user_id = auth.uid();
  if r is not null then return r; end if;
  if e is null then return null; end if;
  update personas set user_id = auth.uid() where email = e and user_id is null and activo and not anonimizado returning id into r;
  return r;
end $$;

-- A1: los inicios de sesión quedan en la bitácora
create or replace function public.registrar_sesion() returns void
language plpgsql security definer set search_path = public as $$
declare yo uuid := mi_persona();
begin
  perform _exigir(auth.uid() is not null, 'Debes iniciar sesión.');
  if yo is null then return; end if;   -- un usuario sin ficha habilitada no escribe en la bitácora
  if exists (select 1 from bitacora b where b.tabla = 'sesion' and b.accion = 'LOGIN' and b.registro = yo::text
              and b.ts > clock_timestamp() - interval '60 seconds') then return; end if;
  perform _encadenar('LOGIN', 'sesion', yo::text, jsonb_build_object('email', auth.jwt() ->> 'email', 'aal', auth.jwt() ->> 'aal'), false);
end $$;

create or replace function public.guardar_config(p_iglesia text, p_rut text, p_fecha_inicio date, p_plazo int, p_tope bigint,
  p_2fa boolean, p_dias_gracia int, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare c config;
begin
  perform _actor(array['admin']);
  select * into c from config for update;
  perform _exigir(p_rut is null or trim(p_rut) = '' or validar_rut(p_rut), 'RUT de la iglesia no válido.');
  perform _exigir(char_length(trim(coalesce(p_iglesia, ''))) between 2 and 120, 'Escribe el nombre de la iglesia (entre 2 y 120 caracteres).');
  perform _exigir(nullif(trim(p_url), '') is null or trim(p_url) ~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?(/[^[:space:]]*)?$',
                  'La dirección pública debe empezar con https:// y no llevar espacios.');
  if p_fecha_inicio is distinct from c.fecha_inicio then
    perform _exigir(not exists (select 1 from movimientos where origen not in ('importado','apertura'))
                    and not exists (select 1 from cierres), 'La fecha de inicio ya no se puede cambiar: hay registros o cierres.');
    perform _exigir(p_fecha_inicio is not null and p_fecha_inicio > coalesce((select max(fecha) from movimientos where origen in ('importado','apertura')), '-infinity'),
                    'La fecha de inicio debe ser posterior a la historia ya cargada.');
  end if;
  update config set iglesia = trim(p_iglesia), rut = normalizar_rut(p_rut), fecha_inicio = p_fecha_inicio,
    plazo_registro_dias = coalesce(p_plazo, 7), tope_sin_aprobacion = coalesce(p_tope, 0), exigir_2fa = coalesce(p_2fa, false),
    dias_gracia_cierre = coalesce(p_dias_gracia, 10), url_publica = nullif(rtrim(trim(p_url), '/'), ''), updated_at = now() where id = 1;
end $$;

create or replace function public.guardar_fondo(p_id int, p_nombre text, p_permite_secretario boolean, p_activo boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare r int;
begin
  perform _actor(array['admin']);
  if p_id is null then
    insert into fondos (nombre, permite_secretario) values (trim(p_nombre), coalesce(p_permite_secretario, false)) returning id into r;
  else
    update fondos set nombre = trim(p_nombre), permite_secretario = coalesce(p_permite_secretario, false), activo = coalesce(p_activo, true)
     where id = p_id returning id into r;
  end if;
  return r;
end $$;

create or replace function public.guardar_custodia(p_id int, p_nombre text, p_tipo text, p_responsable uuid, p_notas text, p_activo boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare r int;
begin
  perform _actor(array['admin','tesorero']);
  if p_id is null then
    insert into custodias (nombre, tipo, responsable_id, notas) values (trim(p_nombre), p_tipo, p_responsable, p_notas) returning id into r;
  else
    -- Art. 26 b): una cuenta de la iglesia con movimientos no deja de serlo (ni otra pasa a serlo), para que nadie esquive el visto bueno del presidente.
    perform _exigir(not exists (select 1 from custodias where id = p_id and tipo is distinct from p_tipo and 'cuenta_iglesia' in (tipo, p_tipo))
                    or not exists (select 1 from movimientos where p_id in (custodia_id, custodia_destino_id)),
                    'Esta custodia ya tiene movimientos: no puede dejar de ser cuenta de la iglesia ni pasar a serlo. Crea otra custodia con el tipo correcto.');
    update custodias set nombre = trim(p_nombre), tipo = p_tipo, responsable_id = p_responsable, notas = p_notas, activo = coalesce(p_activo, true)
     where id = p_id returning id into r;
  end if;
  return r;
end $$;

create or replace function public.guardar_categoria(p_id int, p_tipo text, p_nombre text, p_entrega boolean, p_renta boolean, p_activo boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare r int;
begin
  perform _actor(array['admin','tesorero']);
  if p_id is null then
    insert into categorias (tipo, nombre, entrega, posible_renta) values (p_tipo, trim(p_nombre), coalesce(p_entrega, false), coalesce(p_renta, false)) returning id into r;
  else
    update categorias set nombre = trim(p_nombre), entrega = coalesce(p_entrega, false), posible_renta = coalesce(p_renta, false), activo = coalesce(p_activo, true)
     where id = p_id returning id into r;
  end if;
  return r;
end $$;

-- Ficha de persona (aportantes, beneficiarios, equipo). Los roles se asignan aparte (solo administrador).
-- Una persona natural se guarda con nombres, apellido paterno y apellido materno (este último opcional); «nombre» es la suma de los tres.
-- Una llamada que solo trae p_nombre (la app anterior a este cambio) sigue funcionando: guarda el nombre completo y deja las partes vacías.
-- La versión anterior tenía tres parámetros menos: se elimina para que no queden dos funciones con el mismo nombre.
drop function if exists public.guardar_persona(uuid, text, text, text, text, text, text, boolean, boolean, uuid, boolean, date, text, boolean);
create or replace function public.guardar_persona(p_id uuid, p_nombre text, p_tipo text default 'persona', p_email text default null,
  p_telefono text default null, p_rut text default null, p_cargo text default null, p_directorio boolean default false,
  p_familiar_directorio boolean default false, p_familia uuid default null, p_consentimiento boolean default false,
  p_consentimiento_fecha date default null, p_consentimiento_medio text default null, p_activo boolean default true,
  p_nombres text default null, p_apellido_paterno text default null, p_apellido_materno text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid; e text := nullif(lower(trim(p_email)), ''); tel text := normalizar_telefono(p_telefono);
        tp text := coalesce(p_tipo, 'persona'); antes personas;
        nom text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
        ns text := nullif(regexp_replace(trim(coalesce(p_nombres, '')), '\s+', ' ', 'g'), '');
        ap text := nullif(regexp_replace(trim(coalesce(p_apellido_paterno, '')), '\s+', ' ', 'g'), '');
        am text := nullif(regexp_replace(trim(coalesce(p_apellido_materno, '')), '\s+', ' ', 'g'), '');
begin
  me := _actor(array['admin','tesorero','receptor','secretario']);
  if p_id is not null then
    select * into antes from personas where id = p_id;
    perform _exigir(antes.id is not null, 'Persona no encontrada.');
    perform _exigir(not antes.anonimizado, 'Esta persona retiró sus datos.');
  end if;
  if tp = 'entidad' then
    ns := null; ap := null; am := null;
  elsif ns is not null or ap is not null or am is not null then
    perform _exigir(ns is not null and ap is not null, 'Escribe los nombres y el apellido paterno. El apellido materno es opcional.');
    perform _exigir(char_length(ns) between 2 and 60, 'Los nombres deben tener entre 2 y 60 caracteres.');
    perform _exigir(char_length(ap) between 2 and 40, 'El apellido paterno debe tener entre 2 y 40 caracteres.');
    perform _exigir(am is null or char_length(am) between 2 and 40, 'El apellido materno debe tener entre 2 y 40 caracteres.');
    perform _exigir(concat_ws(' ', ns, ap, am) !~ '[0-9@<>{}\[\]/\\|_=+*#$%^&()!?,;:"]',
                    'Los nombres y apellidos se escriben solo con letras. Se aceptan espacios, guiones, apóstrofes y puntos.');
    nom := concat_ws(' ', ns, ap, am);
  elsif antes.id is not null and antes.nombres is not null and nom = antes.nombre then
    ns := antes.nombres; ap := antes.apellido_paterno; am := antes.apellido_materno;   -- no cambió el nombre: se conservan sus partes
  end if;
  perform _exigir(char_length(nom) between 2 and 120, 'Escribe el nombre completo (entre 2 y 120 caracteres).');
  perform _exigir(p_rut is null or trim(p_rut) = '' or validar_rut(p_rut), 'RUT no válido.');
  perform _exigir(e is null or validar_email(e), 'El correo no es válido. Debe tener la forma nombre@dominio.cl.');
  perform _exigir(nullif(trim(p_telefono), '') is null or validar_telefono(tel),
                  'El teléfono no es válido. Escríbelo con sus 9 dígitos (por ejemplo 9 1234 5678) o con el código de país.');
  -- El consentimiento puede quedar pendiente (la persona lo acepta al entrar). Si ya lo aceptó ella misma en la app,
  -- la ficha lo conserva: solo la persona lo retira, desde Mi cuenta.
  if antes.id is not null and antes.consentimiento and (select c.decision = 'acepta' from consentimientos c
       where c.persona_id = p_id order by c.created_at desc, c.id desc limit 1) then
    p_consentimiento := true; p_consentimiento_fecha := antes.consentimiento_fecha; p_consentimiento_medio := antes.consentimiento_medio;
  end if;
  perform _exigir(p_familia is null or p_familia is distinct from p_id, 'Una persona no puede ser su propio grupo familiar.');
  if p_id is null then
    insert into personas (nombre, nombres, apellido_paterno, apellido_materno, tipo, email, telefono, rut, cargo, directorio, familiar_directorio, familia_id,
                          consentimiento, consentimiento_fecha, consentimiento_medio, created_by)
    values (nom, ns, ap, am, tp, e, tel, normalizar_rut(p_rut), nullif(trim(p_cargo), ''),
            coalesce(p_directorio, false), coalesce(p_familiar_directorio, false), p_familia,
            tp = 'persona' and coalesce(p_consentimiento, false), case when tp = 'persona' and p_consentimiento then coalesce(p_consentimiento_fecha, _hoy()) end,
            case when tp = 'persona' and p_consentimiento then nullif(trim(p_consentimiento_medio), '') end, me)
    returning id into r;
  else
    update personas set nombre = nom, nombres = ns, apellido_paterno = ap, apellido_materno = am, tipo = tp, email = e, telefono = tel,
      rut = normalizar_rut(p_rut), cargo = nullif(trim(p_cargo), ''), directorio = coalesce(p_directorio, false),
      familiar_directorio = coalesce(p_familiar_directorio, false), familia_id = p_familia,
      consentimiento = tp = 'persona' and coalesce(p_consentimiento, false),
      consentimiento_fecha = case when tp = 'persona' and p_consentimiento then coalesce(p_consentimiento_fecha, consentimiento_fecha, _hoy()) end,
      consentimiento_medio = case when tp = 'persona' and p_consentimiento then nullif(trim(p_consentimiento_medio), '') end, activo = coalesce(p_activo, true),
      invitado_at = case when email is distinct from e then null else invitado_at end   -- la invitación fue al correo anterior
    where id = p_id returning id into r;
  end if;
  return r;
end $$;

-- Cambio de permisos: solo el administrador; queda en la bitácora (A1).
-- S3: nadie se agrega roles ni sube su tope a sí mismo (sí puede quitárselos); no se puede dejar sin administrador o tesorero a quien ya los tenía.
create or replace function public.asignar_roles(p_persona uuid, p_roles text[], p_tope bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; antes personas; nuevos text[] := coalesce(p_roles, '{}');
begin
  me := _actor(array['admin']);
  select * into antes from personas where id = p_persona and not anonimizado;
  perform _exigir(antes.id is not null, 'Persona no encontrada.');
  perform _exigir(cardinality(nuevos) = 0 or antes.email is not null, 'Para dar acceso, la persona necesita un correo.');
  perform _exigir(nuevos <@ array['admin','tesorero','contador','receptor','secretario','aprobador','revisor','aportante'], 'Rol desconocido.');
  if p_persona = me then
    perform _exigir(nuevos <@ antes.roles, 'No puedes agregarte roles a ti mismo. Pídeselo a otro administrador.');
    perform _exigir(not ('aprobador' = any(nuevos)) or p_tope is not distinct from antes.tope_aprobacion
                    or (p_tope is not null and antes.tope_aprobacion is not null and p_tope < antes.tope_aprobacion),
                    'No puedes subir tu propio tope de aprobación. Pídeselo a otro administrador.');
  end if;
  update personas set roles = nuevos, tope_aprobacion = p_tope where id = p_persona;
  perform _exigir(exists (select 1 from personas where activo and 'admin' = any(roles)), 'Debe quedar al menos un administrador activo.');
  perform _exigir(not ('tesorero' = any(antes.roles)) or exists (select 1 from personas where activo and 'tesorero' = any(roles)),
    'Debe quedar al menos un tesorero activo. Asigna el rol a otra persona antes de quitarlo.');
end $$;

-- ---------- invitaciones ----------
-- El correo lo envía la función «invitar» de Supabase (supabase/functions/invitar), que usa la clave secreta del proyecto.
-- Quién puede invitar y a quién se decide aquí, con la sesión de quien pide: la función no tiene reglas propias.
create or replace function public.preparar_invitacion(p_persona uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p personas;
begin
  perform _actor(array['admin']);
  select * into p from personas where id = p_persona and tipo = 'persona' and activo and not anonimizado;
  perform _exigir(p.id is not null, 'Elige a una persona activa.');
  perform _exigir(p.email is not null, 'Escribe primero su correo en la ficha.');
  perform _exigir(cardinality(p.roles) > 0, 'Dale primero un rol: sin un rol no podría usar la app.');
  perform _exigir(p.user_id is null, 'Esta persona ya entró a la app. Si olvidó su contraseña, que toque «Olvidé mi contraseña» al entrar.');
  perform _exigir(p.invitado_at is null or p.invitado_at < clock_timestamp() - interval '1 minute', 'Acabas de enviarle la invitación. Espera un minuto antes de enviarla otra vez.');
  return jsonb_build_object('email', p.email);
end $$;
create or replace function public.anotar_invitacion(p_persona uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _actor(array['admin']);
  update personas set invitado_at = clock_timestamp()
   where id = p_persona and activo and not anonimizado and user_id is null and email is not null and cardinality(roles) > 0;
  perform _exigir(found, 'Elige a una persona activa que aún no entre a la app.');
end $$;

-- Derecho a retirar datos sin romper la regla de no borrar: los montos quedan, se retira el vínculo con la persona
create or replace function public.anonimizar_persona(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _actor(array['admin','tesorero']);
  perform _exigir(length(trim(coalesce(p_motivo, ''))) >= 5, 'Indica el motivo de la solicitud.');
  perform _exigir(not exists (select 1 from personas where id = p_id and roles && array['admin','tesorero','aprobador']), 'Primero quita los roles de la persona.');
  update personas set nombre = 'Persona retirada ' || left(id::text, 6), nombres = null, apellido_paterno = null, apellido_materno = null,
    email = null, telefono = null, rut = null, user_id = null, invitado_at = null,
    roles = '{}', anonimizado = true, activo = false, consentimiento = false, consentimiento_fecha = null,
    consentimiento_medio = 'Retiro: ' || trim(p_motivo)
  where id = p_id and not anonimizado;
  perform _exigir(found, 'Persona no encontrada o ya retirada.');
  -- El banco también escribió su nombre en las líneas de la cartola unidas a sus recibos: queda el tipo de operación, sin el nombre.
  update cartola_lineas l set descripcion = case when strpos(l.descripcion, ' · ') > 0 then split_part(l.descripcion, ' · ', 1) else 'Abono' end || ' · persona retirada'
    from movimientos m join recibos r on r.id = m.recibo_id where l.movimiento_id = m.id and r.persona_id = p_id;
end $$;

-- ---------- acuerdos, compromisos y obligaciones ----------
create or replace function public._acuerdo_asamblea(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from acuerdos where id = p and organo = 'asamblea')
$$;
create or replace function public._msg_acuerdo_asamblea() returns text
language sql immutable set search_path = public as $$
  select 'Elige un acuerdo de la asamblea. Según el estatuto (art. 22), un préstamo o una hipoteca los aprueba la asamblea, no el directorio.'::text
$$;

-- Art. 26 b): ¿este movimiento gira dinero de una cuenta de la iglesia? Las entregas de ofrenda con su acuerdo no cuentan:
-- son dinero que solo pasa (la confirma quien la recibe), igual que no cuentan para el tope sin aprobación.
create or replace function public._gira_cuenta_iglesia(p_tipo text, p_custodia int, p_categoria int, p_acuerdo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_tipo in ('egreso','traspaso')
     and exists (select 1 from custodias where id = p_custodia and tipo = 'cuenta_iglesia')
     and not (p_acuerdo is not null and coalesce((select entrega from categorias where id = p_categoria), false))
$$;

-- Art. 26 b): el administrador indica quién es el presidente, con el acuerdo de asamblea que lo eligió.
-- Debe tener usuario, el rol de aprobador e integrar el directorio. El cambio queda en la bitácora (tabla config).
create or replace function public.designar_presidente(p_persona uuid, p_acuerdo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p personas;
begin
  perform _actor(array['admin']);
  select * into p from personas where id = p_persona and activo and not anonimizado and tipo = 'persona';
  perform _exigir(found, 'Elige a una persona activa.');
  perform _exigir(p.user_id is not null, 'El presidente necesita su usuario en la app para aprobar los giros. Que entre una vez y vuelve a intentarlo.');
  perform _exigir('aprobador' = any(p.roles), 'Dale primero el rol de aprobador: el presidente aprueba los giros de la cuenta de la iglesia.');
  perform _exigir(p.directorio, 'Marca en su ficha que integra el directorio.');
  perform _exigir(exists (select 1 from acuerdos where id = p_acuerdo and organo = 'asamblea' and fecha <= _hoy()),
                  'Elige el acuerdo de la asamblea que lo eligió presidente.');
  update config set presidente_id = p_persona, presidente_acuerdo_id = p_acuerdo, updated_at = now() where id = 1;
end $$;
create or replace function public.registrar_acuerdo(p_fecha date, p_organo text, p_numero text, p_materia text, p_vigente_hasta date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(array['secretario','tesorero']);
  perform _exigir(p_fecha <= _hoy(), 'La fecha del acuerdo no puede ser futura.');
  insert into acuerdos (fecha, organo, numero, materia, vigente_hasta, created_by)
  values (p_fecha, p_organo, nullif(trim(p_numero), ''), trim(p_materia), p_vigente_hasta, me) returning id into r;
  return r;
end $$;

create or replace function public.guardar_compromiso(p_id uuid, p_persona uuid, p_fondo int, p_cuota bigint, p_periodicidad text,
  p_inicio date, p_fin date default null, p_activo boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(array['tesorero','receptor']);
  if p_id is null then
    perform _exigir(exists (select 1 from personas where id = p_persona and tipo = 'persona' and consentimiento and not anonimizado),
      'La persona no tiene su consentimiento registrado.');
    insert into compromisos (persona_id, fondo_id, cuota, periodicidad, inicio, fin, created_by)
    values (p_persona, p_fondo, p_cuota, p_periodicidad, p_inicio, p_fin, me) returning id into r;
  else
    -- la cuota pactada no se edita: se termina el compromiso y se crea otro
    update compromisos set fin = p_fin, activo = coalesce(p_activo, true) where id = p_id returning id into r;
    perform _exigir(r is not null, 'Compromiso no encontrado.');
  end if;
  return r;
end $$;

drop function if exists public.guardar_obligacion(text, text, text, uuid, text, int, bigint, date, int, text);
create or replace function public.guardar_obligacion(p_tipo text, p_nombre text, p_acreedor text, p_persona uuid, p_documento text,
  p_fondo int, p_monto bigint, p_inicio date, p_dia_pago int, p_notas text default null, p_acuerdo uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(array['tesorero']);
  if p_acuerdo is not null then perform _exigir(_acuerdo_asamblea(p_acuerdo), _msg_acuerdo_asamblea()); end if;
  insert into obligaciones (tipo, nombre, acreedor, persona_id, documento, fondo_id, monto, inicio, dia_pago, notas, acuerdo_id, created_by)
  values (p_tipo, trim(p_nombre), trim(p_acreedor), p_persona, p_documento, p_fondo, p_monto, p_inicio, p_dia_pago, p_notas, p_acuerdo, me) returning id into r;
  return r;
end $$;

-- Art. 22 d) y e): enlaza una deuda a su acuerdo de asamblea. Una vez enlazado no se cambia: si hubo error, se anota en la bitácora con una observación.
create or replace function public.enlazar_acuerdo_obligacion(p_obligacion uuid, p_acuerdo uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _actor(array['tesorero','secretario']);
  perform _exigir(exists (select 1 from obligaciones where id = p_obligacion), 'Deuda no encontrada.');
  perform _exigir(_acuerdo_asamblea(p_acuerdo), _msg_acuerdo_asamblea());
  update obligaciones set acuerdo_id = p_acuerdo where id = p_obligacion and acuerdo_id is null;
  perform _exigir(found, 'Esta deuda ya tiene su acuerdo enlazado.');
end $$;

-- p_cuotas: [{"numero":1,"vencimiento":"2027-01-05","monto":350000,"capital":200000}, ...]  (solo se agregan)
create or replace function public.cargar_cuotas(p_obligacion uuid, p_cuotas jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid; x jsonb; n int := 0;
begin
  me := _actor(array['tesorero']);
  perform _exigir(exists (select 1 from obligaciones where id = p_obligacion), 'Obligación no encontrada.');
  for x in select * from jsonb_array_elements(p_cuotas) loop
    insert into cuotas_obligacion (obligacion_id, numero, vencimiento, monto, capital, created_by)
    values (p_obligacion, (x ->> 'numero')::int, (x ->> 'vencimiento')::date, (x ->> 'monto')::bigint,
            coalesce((x ->> 'capital')::bigint, (x ->> 'monto')::bigint), me)
    on conflict (obligacion_id, numero) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---------- metas: avance de una deuda o de una recaudación ----------
-- Crea o edita una meta. El tipo y a qué apunta (la deuda o el fondo) no cambian después: para medir otra cosa se crea otra meta.
create or replace function public.guardar_meta(p_id uuid, p_nombre text, p_tipo text default null, p_obligacion uuid default null,
  p_fondo int default null, p_monto bigint default null, p_desde date default null, p_hasta date default null,
  p_mostrar text default 'ambos', p_visible text default 'tesoreria', p_notas text default null, p_activa boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid; antes metas; tp text; ob uuid; fo int;
        nom text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
begin
  me := _actor(array['tesorero']);
  if p_id is not null then
    select * into antes from metas where id = p_id;
    perform _exigir(antes.id is not null, 'Meta no encontrada.');
  end if;
  tp := coalesce(antes.tipo, p_tipo);
  perform _exigir(coalesce(tp, '') in ('deuda','recaudacion'), 'Elige qué mide la meta: una deuda o lo que se junta en un fondo.');
  perform _exigir(char_length(nom) between 3 and 120, 'Escribe el nombre de la meta (entre 3 y 120 caracteres).');
  perform _exigir(coalesce(p_mostrar, 'ambos') in ('porcentaje','monto','ambos'), 'Elige cómo se muestra el avance.');
  perform _exigir(coalesce(p_visible, 'tesoreria') in ('tesoreria','miembros','publico'), 'Elige quién puede ver la meta.');
  perform _exigir(p_notas is null or char_length(p_notas) <= 500, 'La nota puede tener como máximo 500 caracteres.');
  perform _exigir(p_hasta is null or p_hasta between date '2000-01-01' and date '2100-12-31', 'La fecha para cumplirla está fuera de rango. Revisa el año.');
  if tp = 'deuda' then
    ob := coalesce(antes.obligacion_id, p_obligacion);
    perform _exigir(exists (select 1 from obligaciones where id = ob), 'Elige la deuda que mide esta meta.');
    perform _exigir(not coalesce(p_activa, true) or not exists (select 1 from metas where obligacion_id = ob and activa and id is distinct from p_id),
                    'Esa deuda ya tiene una meta activa. Edítala en vez de crear otra.');
    perform _exigir(p_hasta is null or p_hasta >= (select inicio from obligaciones where id = ob),
                    'La fecha para cumplirla no puede ser anterior al inicio de la deuda.');
  else
    fo := coalesce(antes.fondo_id, p_fondo);
    perform _exigir(exists (select 1 from fondos where id = fo), 'Elige el fondo donde se junta el dinero.');
    perform _exigir(coalesce(p_monto, 0) > 0, 'Escribe cuánto se quiere juntar.');
    perform _exigir(p_monto <= 99999999999, 'El monto es demasiado grande. Revisa los ceros.');
    perform _exigir(p_desde is not null, 'Elige desde qué fecha se cuentan los ingresos.');
    perform _exigir(p_desde between date '2000-01-01' and date '2100-12-31', 'La fecha de inicio está fuera de rango. Revisa el año.');
    perform _exigir(p_hasta is null or p_hasta >= p_desde, 'La fecha para cumplirla no puede ser anterior a la fecha de inicio.');
  end if;
  if p_id is null then
    insert into metas (nombre, tipo, obligacion_id, fondo_id, monto, desde, hasta, mostrar, visible, notas, created_by)
    values (nom, tp, ob, fo, case when tp = 'recaudacion' then p_monto end, case when tp = 'recaudacion' then p_desde end, p_hasta,
            coalesce(p_mostrar, 'ambos'), coalesce(p_visible, 'tesoreria'), nullif(trim(p_notas), ''), me)
    returning id into r;
  else
    update metas set nombre = nom, monto = case when tp = 'recaudacion' then p_monto end, desde = case when tp = 'recaudacion' then p_desde end,
      hasta = p_hasta, mostrar = coalesce(p_mostrar, 'ambos'), visible = coalesce(p_visible, 'tesoreria'),
      notas = nullif(trim(p_notas), ''), activa = coalesce(p_activa, true)
    where id = p_id returning id into r;
  end if;
  return r;
end $$;

-- Avance de una meta, calculado en el momento desde los movimientos.
--   avance      -> solo movimientos vigentes: aprobados y no anulados. Es lo que ya está pagado o recaudado.
--   en_tramite  -> movimientos que esperan la aprobación de otra persona. Se informa aparte y no suma al avance.
-- En una deuda cuenta el capital: una cuota suma su capital cuando está pagada completa, y un abono sin cuota suma entero
-- (la misma regla del saldo de la deuda). En una recaudación cuentan los ingresos del fondo desde la fecha de inicio; no se
-- descuentan los gastos ni se cuentan los saldos de apertura ni los traspasos.
-- p_montos = false entrega solo porcentajes; p_detalle agrega lo que solo ve tesorería.
create or replace function public._avance_meta(m public.metas, p_montos boolean, p_detalle boolean) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare total bigint; firme bigint := 0; con_tramite bigint := 0; directo bigint := 0; directo_t bigint := 0;
        cu jsonb; prox jsonb; n_pagos int := 0; ultimo date; en_dinero bigint := 0; pct numeric; pct_t numeric; r jsonb;
begin
  if m.tipo = 'deuda' then
    select o.monto into total from obligaciones o where o.id = m.obligacion_id;
    with c as (
      select q.numero, q.vencimiento, q.monto, q.capital,
             coalesce((select sum(x.monto) from movimientos x where x.cuota_id = q.id and x.estado = 'vigente'), 0) as pagado,
             coalesce((select sum(x.monto) from movimientos x where x.cuota_id = q.id and x.estado in ('vigente','por_aprobar')), 0) as pagado_t
        from cuotas_obligacion q where q.obligacion_id = m.obligacion_id)
    select coalesce(sum(c.capital) filter (where c.pagado >= c.monto), 0), coalesce(sum(c.capital) filter (where c.pagado_t >= c.monto), 0),
           case when count(*) > 0 then jsonb_build_object('total', count(*), 'pagadas', count(*) filter (where c.pagado >= c.monto),
                                                           'vencidas', count(*) filter (where c.pagado < c.monto and c.vencimiento < _hoy())) end,
           (select jsonb_build_object('numero', s.numero, 'vencimiento', s.vencimiento)
                   || case when p_montos then jsonb_build_object('monto', s.monto, 'pagado', s.pagado) else '{}'::jsonb end
              from c s where s.pagado < s.monto order by s.vencimiento, s.numero limit 1)
      into firme, con_tramite, cu, prox from c;
    select coalesce(sum(x.monto) filter (where x.estado = 'vigente'), 0), coalesce(sum(x.monto), 0) into directo, directo_t
      from movimientos x where x.obligacion_id = m.obligacion_id and x.cuota_id is null and x.estado in ('vigente','por_aprobar');
    firme := firme + directo; con_tramite := con_tramite + directo_t;
    select count(*), max(x.fecha), coalesce(sum(x.monto), 0) into n_pagos, ultimo, en_dinero
      from movimientos x where x.obligacion_id = m.obligacion_id and x.estado = 'vigente';
  else
    total := m.monto;
    select coalesce(sum(x.monto) filter (where x.estado = 'vigente'), 0), coalesce(sum(x.monto), 0),
           count(*) filter (where x.estado = 'vigente'), max(x.fecha) filter (where x.estado = 'vigente')
      into firme, con_tramite, n_pagos, ultimo
      from movimientos x
     where x.fondo_id = m.fondo_id and x.tipo = 'ingreso' and x.estado in ('vigente','por_aprobar')
       and x.fecha >= m.desde and (m.hasta is null or x.fecha <= m.hasta);
    en_dinero := firme;
  end if;
  total := coalesce(total, 0);
  firme := least(firme, total); con_tramite := least(greatest(con_tramite, firme), total);
  -- El porcentaje se trunca a un decimal: 100 % aparece solo cuando la meta está cumplida.
  pct := case when total > 0 then trunc(firme * 100.0 / total, 1) else 0 end;
  pct_t := case when total > 0 then trunc(con_tramite * 100.0 / total, 1) - pct else 0 end;
  r := jsonb_build_object('id', m.id, 'nombre', m.nombre, 'tipo', m.tipo, 'mostrar', m.mostrar, 'desde', m.desde, 'hasta', m.hasta,
         'pct', pct, 'pct_tramite', pct_t, 'cumplida', total > 0 and firme >= total, 'cuotas', cu, 'proxima', prox, 'ultimo_pago', ultimo);
  if p_montos then
    r := r || jsonb_build_object('total', total, 'avance', firme, 'en_tramite', con_tramite - firme, 'falta', total - firme);
  end if;
  if p_detalle then
    r := r || jsonb_build_object('pagos', n_pagos, 'pagado_en_dinero', en_dinero, 'visible', m.visible, 'activa', m.activa, 'notas', m.notas,
                                 'obligacion_id', m.obligacion_id, 'fondo_id', m.fondo_id, 'monto_meta', m.monto);
  end if;
  return r;
end $$;

-- Metas con su avance para quien tiene usuario. Tesorería ve todas, con montos y detalle; el resto de los miembros ve las que
-- tesorería publicó para ellos, con montos solo si la meta no es «solo porcentaje».
create or replace function public.avance_metas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tes boolean := ve_tesoreria();
begin
  perform _exigir(tes or es_miembro(), 'Tu usuario no está habilitado en la tesorería.');
  return jsonb_build_object('al', now(), 'metas', (
    select coalesce(jsonb_agg(_avance_meta(m, tes or m.mostrar <> 'porcentaje', tes) order by m.activa desc, m.created_at), '[]'::jsonb)
      from metas m where tes or (m.activa and m.visible in ('miembros','publico'))));
end $$;

-- Metas que tesorería decidió publicar: cualquiera con el enlace ve su nombre y su avance. No lleva acreedor ni datos de personas.
create or replace function public.metas_publicas() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('iglesia', (select iglesia from config), 'al', now(),
    'metas', (select coalesce(jsonb_agg(_avance_meta(m, m.mostrar <> 'porcentaje', false) order by m.created_at), '[]'::jsonb)
                from metas m where m.activa and m.visible = 'publico'))
$$;

-- ---------- inventario (estatuto, art. 26 e) ----------
-- Lo lleva el tesorero. Un bien dado de baja ya no se edita: queda en la lista de bajas con su motivo.
create or replace function public.guardar_bien(p_id uuid, p_nombre text, p_categoria text, p_cantidad int, p_ubicacion text, p_responsable uuid,
  p_fecha date, p_valor bigint, p_origen text, p_movimiento uuid, p_estado text, p_notas text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid; mv movimientos;
begin
  me := _actor(array['tesorero']);
  perform _exigir(length(trim(coalesce(p_nombre, ''))) > 2, 'Escribe qué es el bien (al menos 3 letras).');
  perform _exigir(p_fecha is null or p_fecha <= _hoy(), 'La fecha de compra o de llegada no puede ser futura.');
  perform _exigir(p_responsable is null or exists (select 1 from personas where id = p_responsable and activo and not anonimizado), 'Elige una persona activa como responsable.');
  if p_movimiento is not null then
    select * into mv from movimientos where id = p_movimiento;
    perform _exigir(found and mv.tipo = 'egreso' and mv.estado in ('vigente','por_aprobar'), 'El pago debe ser un egreso vigente del libro.');
    perform _exigir(coalesce(p_origen, 'compra') = 'compra', 'Solo un bien comprado se enlaza a un pago.');
  end if;
  if p_id is null then
    insert into bienes (folio, nombre, categoria, cantidad, ubicacion, responsable_id, fecha_adquisicion, valor, origen, movimiento_id, estado, notas, created_by)
    values (_folio('bien'), trim(p_nombre), coalesce(p_categoria, 'otro'), coalesce(p_cantidad, 1), nullif(trim(p_ubicacion), ''), p_responsable,
            coalesce(p_fecha, mv.fecha), p_valor, coalesce(p_origen, 'compra'), p_movimiento, coalesce(p_estado, 'bueno'), nullif(trim(p_notas), ''), me)
    returning id into r;
  else
    perform _exigir(exists (select 1 from bienes where id = p_id), 'Bien no encontrado.');
    perform _exigir(not exists (select 1 from bienes where id = p_id and baja_fecha is not null), 'Este bien está dado de baja y ya no se edita.');
    update bienes set nombre = trim(p_nombre), categoria = coalesce(p_categoria, 'otro'), cantidad = coalesce(p_cantidad, 1), ubicacion = nullif(trim(p_ubicacion), ''),
           responsable_id = p_responsable, fecha_adquisicion = coalesce(p_fecha, mv.fecha), valor = p_valor, origen = coalesce(p_origen, 'compra'),
           movimiento_id = p_movimiento, estado = coalesce(p_estado, 'bueno'), notas = nullif(trim(p_notas), ''), updated_at = now()
     where id = p_id returning id into r;
  end if;
  return r;
end $$;

-- Dar de baja: el bien se vendió, se perdió, se regaló o ya no sirve. No se deshace; si fue un error se registra de nuevo.
create or replace function public.dar_baja_bien(p_id uuid, p_fecha date, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; b bienes;
begin
  me := _actor(array['tesorero']);
  select * into b from bienes where id = p_id for update;
  perform _exigir(found, 'Bien no encontrado.');
  perform _exigir(b.baja_fecha is null, 'Este bien ya está dado de baja.');
  perform _exigir(length(trim(coalesce(p_motivo, ''))) >= 5, 'Explica por qué se da de baja (al menos 5 letras): se vendió, se perdió, ya no sirve…');
  perform _exigir(p_fecha is not null and p_fecha <= _hoy(), 'Indica la fecha de la baja; no puede ser futura.');
  perform _exigir(b.fecha_adquisicion is null or p_fecha >= b.fecha_adquisicion, 'La baja no puede ser anterior a la llegada del bien.');
  update bienes set baja_fecha = p_fecha, baja_motivo = trim(p_motivo), baja_por = me, updated_at = now() where id = p_id;
end $$;

-- ---------- movimientos ----------
create or replace function public.registrar_movimiento(p_tipo text, p_fondo int, p_monto bigint, p_fecha date, p_custodia int, p_glosa text,
  p_categoria int default null, p_medio text default 'efectivo', p_persona uuid default null, p_acuerdo uuid default null,
  p_fondo_destino int default null, p_custodia_destino int default null, p_signo int default null, p_corrige uuid default null,
  p_cuota uuid default null, p_obligacion uuid default null, p_conteo uuid default null, p_cliente uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; f fondos; cat categorias; c config; r uuid; req boolean := false; vinc boolean := false;
        cu cuotas_obligacion; ob obligaciones; fd int; cd int;
begin
  if p_cliente is not null then
    select id into r from movimientos where cliente_id = p_cliente;
    if r is not null then return r; end if;
  end if;
  select * into f from fondos where id = p_fondo and activo;
  perform _exigir(found, 'Elige un fondo válido.');
  me := _actor(case when f.permite_secretario then array['tesorero','secretario'] else array['tesorero'] end);
  select * into c from config;
  perform _exigir(p_tipo in ('ingreso','egreso','traspaso','ajuste'), 'Tipo de movimiento no válido.');
  perform _exigir(p_monto > 0, 'El monto debe ser mayor que cero.');
  perform _exigir(length(trim(coalesce(p_glosa, ''))) >= 3, 'Escribe una glosa breve.');
  perform _exigir(exists (select 1 from custodias where id = p_custodia and activo), 'Indica dónde quedó o desde dónde salió el dinero (custodia).');
  if p_tipo in ('ingreso','egreso') then
    select * into cat from categorias where id = p_categoria and tipo = p_tipo and activo;
    perform _exigir(found, 'Elige una categoría de ' || p_tipo || '.');
  elsif p_tipo = 'ajuste' then
    perform _exigir(p_signo in (1, -1), 'Indica si el ajuste suma o resta.');
    perform _exigir(p_corrige is not null and exists (select 1 from movimientos where id = p_corrige), 'Un ajuste debe indicar el movimiento original que corrige.');
    if p_categoria is not null then select * into cat from categorias where id = p_categoria; end if;
  else
    perform _exigir(p_categoria is null, 'Un traspaso no lleva categoría.');
    fd := coalesce(p_fondo_destino, p_fondo); cd := coalesce(p_custodia_destino, p_custodia);
    perform _exigir(exists (select 1 from fondos where id = fd and activo) and exists (select 1 from custodias where id = cd and activo), 'Destino del traspaso no válido.');
    perform _exigir(fd <> p_fondo or cd <> p_custodia, 'Un traspaso debe cambiar de fondo o de custodia.');
  end if;
  if p_corrige is not null and p_tipo <> 'ajuste' then
    perform _exigir(exists (select 1 from movimientos where id = p_corrige and estado = 'anulado'), 'Solo se registra de nuevo un movimiento anulado. Para corregir un mes cerrado usa un ajuste.');
  end if;
  if p_persona is not null then
    perform _exigir(exists (select 1 from personas where id = p_persona and not anonimizado), 'Persona no válida.');
    vinc := _vinculado(p_persona);
  end if;
  if p_cuota is not null then
    select * into cu from cuotas_obligacion where id = p_cuota;
    perform _exigir(found and p_tipo = 'egreso', 'Cuota no válida.');
    p_obligacion := cu.obligacion_id;
  end if;
  if p_obligacion is not null then
    select * into ob from obligaciones where id = p_obligacion;
    perform _exigir(found and p_tipo = 'egreso' and ob.fondo_id = p_fondo, 'La obligación pertenece a otro fondo.');
    if p_persona is null and ob.persona_id is not null then p_persona := ob.persona_id; vinc := _vinculado(p_persona); end if;
  end if;
  if p_conteo is not null then
    perform _exigir(p_tipo = 'egreso' and exists (select 1 from conteos where id = p_conteo and estado <> 'anulado' and fecha = p_fecha),
      'El gasto del día debe tener la fecha del conteo.');
  end if;
  if p_tipo = 'egreso' and vinc and p_acuerdo is null and not coalesce(cat.entrega, false) then
    raise exception using message = 'El beneficiario integra el directorio o es familiar directo: adjunta el acuerdo que respalda el pago.', errcode = 'P0001';
  end if;
  if coalesce(cat.entrega, false) then
    perform _exigir(p_persona is not null, 'Indica quién recibe la entrega.');
    perform _exigir(p_acuerdo is not null, 'Una entrega con destinatario necesita el acuerdo que la respalda.');
  end if;
  if p_acuerdo is not null then
    perform _exigir(exists (select 1 from acuerdos where id = p_acuerdo and fecha <= p_fecha and (vigente_hasta is null or vigente_hasta >= p_fecha)),
      'El acuerdo no existe o no estaba vigente en esa fecha.');
  end if;
  -- Cuatro ojos: egresos sobre el tope, pagos a vinculados o a uno mismo, ajustes y traspasos entre fondos
  req := p_tipo = 'ajuste'
      or (p_tipo = 'traspaso' and fd <> p_fondo)
      or (p_tipo = 'egreso' and not (coalesce(cat.entrega, false) and p_acuerdo is not null)
          and (p_monto > c.tope_sin_aprobacion or vinc or _familia(me, p_persona)))
      or (p_tipo = 'egreso' and _familia(me, p_persona))
      or _gira_cuenta_iglesia(p_tipo, p_custodia, p_categoria, p_acuerdo);
  insert into movimientos (folio, fondo_id, fondo_destino_id, tipo, signo, categoria_id, monto, fecha, tardio, medio, custodia_id,
    custodia_destino_id, persona_id, glosa, origen, conteo_id, obligacion_id, cuota_id, acuerdo_id, corrige_id, estado,
    requiere_aprobacion, entrega_estado, created_by, cliente_id)
  values (_folio('movimiento'), p_fondo, case when p_tipo = 'traspaso' then fd end, p_tipo, case when p_tipo = 'ajuste' then p_signo end,
    p_categoria, p_monto, p_fecha, p_fecha < _hoy() - c.plazo_registro_dias, p_medio, p_custodia,
    case when p_tipo = 'traspaso' then cd end, p_persona, trim(p_glosa), 'manual', p_conteo, p_obligacion, p_cuota, p_acuerdo, p_corrige,
    case when req then 'por_aprobar' else 'vigente' end, req, case when cat.entrega then 'por_confirmar' end, me, p_cliente)
  returning id into r;
  return r;
end $$;

create or replace function public.aprobar_movimiento(p_mov uuid, p_aprobar boolean, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; m movimientos; tope bigint; pres uuid;
begin
  me := _actor(array['aprobador']);
  select * into m from movimientos where id = p_mov for update;
  perform _exigir(found and m.estado = 'por_aprobar', 'Este movimiento no está esperando aprobación.');
  perform _exigir(m.created_by <> me, 'Quien registra no puede aprobar su propio registro. Debe aprobarlo otra persona.');
  if _familia(me, m.persona_id) then
    raise exception using message = 'No puedes aprobar un pago a ti mismo o a un familiar. Debe aprobarlo otro aprobador, con el acuerdo adjunto.', errcode = 'P0001';
  end if;
  if p_aprobar then
    perform _exigir(not _vinculado(m.persona_id) or m.acuerdo_id is not null, 'Falta el acuerdo que respalda este pago a un integrante del directorio o familiar.');
    -- Art. 26 b): lo que sale de la cuenta de la iglesia lo aprueba el presidente. Si el pago es para él o su familia,
    -- no puede aprobarlo él (regla anterior): lo aprueba otro aprobador, con el acuerdo adjunto.
    if _gira_cuenta_iglesia(m.tipo, m.custodia_id, m.categoria_id, m.acuerdo_id) then
      select presidente_id into pres from config;
      perform _exigir(pres is not null, 'Este pago sale de la cuenta de la iglesia y lo aprueba el presidente, pero falta indicar quién es. El administrador lo indica en Ajustes.');
      perform _exigir(me = pres or _familia(pres, m.persona_id), 'Este pago sale de la cuenta de la iglesia: según el estatuto (art. 26 b) lo aprueba el presidente.');
    end if;
    select tope_aprobacion into tope from personas where id = me;
    perform _exigir(tope is null or m.monto <= tope, 'El monto supera tu tope de aprobación. Debe aprobarlo otro aprobador.');
    update movimientos set estado = 'vigente', aprobado_por = me, aprobado_at = now(), nota_aprobacion = nullif(trim(p_nota), '') where id = p_mov;
  else
    perform _exigir(length(trim(coalesce(p_nota, ''))) >= 5, 'Indica el motivo del rechazo.');
    update movimientos set estado = 'rechazado', aprobado_por = me, aprobado_at = now(), nota_aprobacion = trim(p_nota) where id = p_mov;
  end if;
end $$;

create or replace function public.asignar_acuerdo(p_mov uuid, p_acuerdo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m movimientos;
begin
  perform _actor(array['tesorero','secretario']);
  select * into m from movimientos where id = p_mov;
  perform _exigir(found and m.acuerdo_id is null and m.estado <> 'anulado', 'El movimiento ya tiene acuerdo o está anulado.');
  perform _exigir(exists (select 1 from acuerdos where id = p_acuerdo and fecha <= m.fecha and (vigente_hasta is null or vigente_hasta >= m.fecha)),
    'El acuerdo no existe o no estaba vigente en la fecha del movimiento.');
  update movimientos set acuerdo_id = p_acuerdo where id = p_mov;
end $$;

-- Pendiente justificado (falta de respaldo o de confirmación): queda en el cierre
create or replace function public.justificar(p_mov uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid;
begin
  me := _actor(array['tesorero']);
  perform _exigir(length(trim(coalesce(p_texto, ''))) >= 10, 'Explica la justificación (al menos 10 caracteres).');
  -- Una deuda sin su acuerdo de asamblea también se justifica (art. 22): la justificación sale en cada cierre hasta enlazar el acuerdo.
  if exists (select 1 from obligaciones where id = p_mov) then
    update obligaciones set justificacion_acuerdo = trim(p_texto) where id = p_mov and acuerdo_id is null;
    perform _exigir(found, 'Esta deuda ya tiene su acuerdo de asamblea.');
    return;
  end if;
  perform _exigir(not _mes_cerrado((select fecha from movimientos where id = p_mov)), 'El mes está cerrado.');
  update movimientos set justificacion = trim(p_texto), justificado_por = me, justificado_at = now() where id = p_mov and estado <> 'anulado';
  perform _exigir(found, 'Movimiento no encontrado.');
end $$;

-- ---------- entregas con destinatario ----------
create or replace function public.generar_enlace_entrega(p_mov uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text := encode(extensions.gen_random_bytes(18), 'hex') || '.' || (extract(epoch from now() + interval '30 days'))::bigint;
begin
  -- El enlace lleva su vencimiento (30 días). Como la huella guardada cubre el enlace completo, nadie puede cambiarle la fecha.
  perform _actor(array['tesorero','secretario']);
  update movimientos set entrega_token_hash = encode(extensions.digest(t, 'sha256'), 'hex')
   where id = p_mov and entrega_estado = 'por_confirmar' and estado <> 'anulado' and estado <> 'rechazado';
  perform _exigir(found, 'Esta entrega no está esperando confirmación.');
  return t;
end $$;

create or replace function public.confirmar_entrega(p_mov uuid, p_via text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; m movimientos;
begin
  select * into m from movimientos where id = p_mov for update;
  perform _exigir(found and m.entrega_estado = 'por_confirmar' and m.estado in ('vigente','por_aprobar'), 'Esta entrega no está esperando confirmación.');
  if p_via = 'usuario' then
    me := _actor(null, false);
    perform _exigir(me = m.persona_id, 'Solo quien recibe puede confirmar con su usuario.');
  else
    perform _exigir(p_via in ('firma','foto'), 'Forma de confirmación no válida.');
    me := _actor(array['tesorero','secretario']);
    perform _exigir(exists (select 1 from adjuntos where entidad = 'movimiento' and entidad_id = p_mov
                            and tipo_doc = case p_via when 'firma' then 'firma' else 'recibo_firmado' end),
      case p_via when 'firma' then 'Falta la firma en pantalla de quien recibe.' else 'Adjunta la foto del recibo firmado.' end);
  end if;
  update movimientos set entrega_estado = 'confirmada', entrega_via = p_via, entrega_confirmada_at = now(),
    entrega_confirmada_por = me, entrega_nota = nullif(trim(p_nota), ''), entrega_token_hash = null where id = p_mov;
end $$;

-- Enlace enviado al teléfono de quien recibe (no requiere cuenta)
create or replace function public.confirmar_entrega_enlace(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare m movimientos; vence bigint;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{36}(\.[0-9]{9,12})?$' then return jsonb_build_object('ok', false); end if;
  vence := nullif(split_part(p_token, '.', 2), '')::bigint;
  if vence is not null and vence < extract(epoch from now()) then return jsonb_build_object('ok', false, 'motivo', 'vencido'); end if;
  select * into m from movimientos
   where entrega_token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
     and entrega_estado = 'por_confirmar' and estado in ('vigente','por_aprobar') for update;
  if not found then return jsonb_build_object('ok', false); end if;
  update movimientos set entrega_estado = 'confirmada', entrega_via = 'enlace', entrega_confirmada_at = now(), entrega_token_hash = null where id = m.id;
  return jsonb_build_object('ok', true, 'iglesia', (select iglesia from config), 'monto', m.monto, 'fecha', m.fecha);
end $$;

-- ---------- conteo de ofrenda ----------
create or replace function public.crear_conteo(p_fecha date, p_reunion text, p_hubo boolean, p_efectivo bigint, p_transferencias bigint,
  p_destino text default 'general', p_destinatario uuid default null, p_observaciones text default null, p_cliente uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  if p_cliente is not null then
    select id into r from conteos where cliente_id = p_cliente;
    if r is not null then return r; end if;
  end if;
  me := _actor(array['contador']);
  perform _exigir_periodo(p_fecha);
  perform _exigir(not exists (select 1 from conteos where fecha = p_fecha and lower(reunion) = lower(trim(p_reunion)) and estado <> 'anulado'),
    'Ya existe el registro de esa reunión. Hay un registro por culto.');
  insert into conteos (folio, fecha, reunion, hubo_ofrenda, efectivo, transferencias, destino, destinatario_id, fondo_id,
                       observaciones, contador1_id, tardio, cliente_id)
  values (_folio('conteo'), p_fecha, trim(p_reunion), coalesce(p_hubo, true),
          case when p_hubo then coalesce(p_efectivo, 0) else 0 end, case when p_hubo then coalesce(p_transferencias, 0) else 0 end,
          coalesce(p_destino, 'general'), p_destinatario, (select id from fondos where clave = 'general'),
          nullif(trim(p_observaciones), ''), me, p_fecha < _hoy() - (select plazo_registro_dias from config), p_cliente)
  returning id into r;
  return r;
end $$;

-- El segundo contador anota su propio conteo; debe coincidir
create or replace function public.confirmar_conteo(p_id uuid, p_efectivo bigint, p_transferencias bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; c conteos;
begin
  me := _actor(array['contador']);
  select * into c from conteos where id = p_id for update;
  perform _exigir(found and c.estado = 'por_confirmar', 'Este conteo no está esperando confirmación.');
  perform _exigir(c.contador1_id <> me, 'El segundo conteo debe hacerlo otra persona.');
  perform _exigir(coalesce(p_efectivo, 0) = c.efectivo and coalesce(p_transferencias, 0) = c.transferencias,
    'Tu conteo no coincide con el primero. Vuelvan a contar juntos; si el primero estaba errado, pidan anularlo y regístrenlo de nuevo.');
  update conteos set contador2_id = me, contador2_at = now(), estado = 'confirmado' where id = p_id;
end $$;

-- El tesorero confirma que recibió el dinero: se generan los ingresos (y la entrega, si corresponde)
create or replace function public.recibir_conteo(p_id uuid, p_caja int default null, p_cuenta int default null, p_acuerdo uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; c conteos; cat int; cat_e int; tard boolean;
begin
  me := _actor(array['tesorero']);
  select * into c from conteos where id = p_id for update;
  perform _exigir(found and c.estado = 'confirmado', 'El conteo necesita la confirmación de los dos contadores antes de recibirlo.');
  perform _exigir(c.efectivo = 0 or exists (select 1 from custodias where id = p_caja and activo), 'Indica la caja donde queda el efectivo.');
  perform _exigir(c.transferencias = 0 or exists (select 1 from custodias where id = p_cuenta and activo), 'Indica la cuenta que recibió las transferencias.');
  select id into cat from categorias where clave = case c.destino when 'general' then 'ofrenda_culto' when 'pastoral' then 'ofrenda_pastoral' else 'ofrenda_amor' end;
  tard := c.fecha < _hoy() - (select plazo_registro_dias from config);
  if c.efectivo > 0 then
    insert into movimientos (folio, fondo_id, tipo, categoria_id, monto, fecha, tardio, medio, custodia_id, glosa, origen, conteo_id, estado, created_by)
    values (_folio('movimiento'), c.fondo_id, 'ingreso', cat, c.efectivo, c.fecha, tard, 'efectivo', p_caja,
            'Ofrenda ' || c.reunion || ' · efectivo (conteo C-' || c.folio || ')', 'conteo', c.id, 'vigente', me);
  end if;
  if c.transferencias > 0 then
    insert into movimientos (folio, fondo_id, tipo, categoria_id, monto, fecha, tardio, medio, custodia_id, glosa, origen, conteo_id, estado, created_by)
    values (_folio('movimiento'), c.fondo_id, 'ingreso', cat, c.transferencias, c.fecha, tard, 'transferencia', p_cuenta,
            'Ofrenda ' || c.reunion || ' · transferencias (conteo C-' || c.folio || ')', 'conteo', c.id, 'vigente', me);
  end if;
  if c.destino <> 'general' and c.efectivo + c.transferencias > 0 then
    perform _exigir(p_acuerdo is not null and exists (select 1 from acuerdos where id = p_acuerdo and fecha <= c.fecha and (vigente_hasta is null or vigente_hasta >= c.fecha)),
      'Indica el acuerdo vigente que respalda la entrega de esta ofrenda.');
    select id into cat_e from categorias where clave = case c.destino when 'pastoral' then 'entrega_pastoral' else 'entrega_amor' end;
    if c.efectivo > 0 then
      insert into movimientos (folio, fondo_id, tipo, categoria_id, monto, fecha, tardio, medio, custodia_id, persona_id, glosa, origen, conteo_id, acuerdo_id, estado, entrega_estado, created_by)
      values (_folio('movimiento'), c.fondo_id, 'egreso', cat_e, c.efectivo, c.fecha, tard, 'efectivo', p_caja, c.destinatario_id,
              'Entrega ofrenda ' || c.reunion || ' (conteo C-' || c.folio || ')', 'conteo', c.id, p_acuerdo, 'vigente', 'por_confirmar', me);
    end if;
    if c.transferencias > 0 then
      insert into movimientos (folio, fondo_id, tipo, categoria_id, monto, fecha, tardio, medio, custodia_id, persona_id, glosa, origen, conteo_id, acuerdo_id, estado, entrega_estado, created_by)
      values (_folio('movimiento'), c.fondo_id, 'egreso', cat_e, c.transferencias, c.fecha, tard, 'transferencia', p_cuenta, c.destinatario_id,
              'Entrega ofrenda ' || c.reunion || ' · transferencias (conteo C-' || c.folio || ')', 'conteo', c.id, p_acuerdo, 'vigente', 'por_confirmar', me);
    end if;
  end if;
  update conteos set estado = 'recibido', recibido_por = me, recibido_at = now() where id = p_id;
end $$;

-- ---------- recibos del fondo del templo ----------
create or replace function public.registrar_recibo(p_persona uuid, p_clase text, p_monto bigint, p_medio text, p_custodia int,
  p_fecha date default null, p_compromiso uuid default null, p_periodo text default null, p_glosa text default null,
  p_cliente uuid default null, p_capturado timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid; r recibos; f int; cat int; d date := coalesce(p_fecha, _hoy()); cod text;
begin
  if p_cliente is not null then
    select * into r from recibos where cliente_id = p_cliente;
    if found then return jsonb_build_object('id', r.id, 'folio', r.folio, 'codigo', r.codigo, 'registrado_at', r.registrado_at, 'repetido', true); end if;
  end if;
  me := _actor(array['receptor','tesorero']);
  perform _exigir_periodo(d);
  perform _exigir(p_monto > 0, 'El monto debe ser mayor que cero.');
  perform _exigir(exists (select 1 from personas where id = p_persona and tipo = 'persona' and consentimiento and not anonimizado),
    'La persona no tiene su consentimiento registrado.');
  perform _exigir(exists (select 1 from custodias where id = p_custodia and activo), 'Indica dónde queda el dinero.');
  if p_clase = 'cuota' then
    perform _exigir(exists (select 1 from compromisos where id = p_compromiso and persona_id = p_persona and activo), 'Elige el compromiso de la persona.');
    perform _exigir(p_periodo ~ '^\d{4}-(0[1-9]|1[0-2])$', 'Indica el mes de la cuota.');
  else
    perform _exigir(p_clase = 'aporte', 'Indica si es cuota o aporte.');
    perform _exigir(p_compromiso is null or exists (select 1 from compromisos where id = p_compromiso and persona_id = p_persona), 'Compromiso no válido.');
  end if;
  f := (select id from fondos where clave = 'templo');
  cat := (select id from categorias where clave = case p_clase when 'cuota' then 'cuota_templo' else 'aporte_templo' end);
  cod := upper(encode(extensions.gen_random_bytes(6), 'hex'));
  insert into recibos (folio, codigo, persona_id, compromiso_id, clase, periodo_cuota, monto, medio, fecha, fondo_id, custodia_id, glosa,
                       receptor_id, capturado_at, tardio, cliente_id)
  values (_folio('recibo'), cod, p_persona, p_compromiso, p_clase, case when p_clase = 'cuota' then p_periodo end, p_monto, p_medio, d, f, p_custodia,
          nullif(trim(p_glosa), ''), me, p_capturado, d < _hoy() - (select plazo_registro_dias from config), p_cliente)
  returning * into r;
  -- el movimiento no lleva el nombre: el vínculo con la persona queda solo en el recibo (dato sensible)
  insert into movimientos (folio, fondo_id, tipo, categoria_id, monto, fecha, tardio, medio, custodia_id, glosa, origen, recibo_id, estado, created_by)
  values (_folio('movimiento'), f, 'ingreso', cat, p_monto, d, r.tardio, p_medio, p_custodia,
          'Recibo R-' || r.folio || ' · ' || p_clase || coalesce(' ' || p_periodo, ''), 'recibo', r.id, 'vigente', me);
  return jsonb_build_object('id', r.id, 'folio', r.folio, 'codigo', r.codigo, 'registrado_at', r.registrado_at, 'repetido', false);
end $$;

create or replace function public.marcar_recibo_enviado(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _actor(array['receptor','tesorero']);
  update recibos set enviado_at = now() where id = p_id and enviado_at is null;
end $$;

-- ---------- anulación: motivo + aprobación de otra persona (A5) ----------
create or replace function public.solicitar_anulacion(p_entidad text, p_id uuid, p_motivo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid; d date;
begin
  me := _actor(array['tesorero','secretario','receptor','contador']);
  perform _exigir(length(trim(coalesce(p_motivo, ''))) >= 5, 'Escribe el motivo de la anulación.');
  if p_entidad = 'movimiento' then
    select fecha into d from movimientos where id = p_id and estado in ('vigente','por_aprobar') and origen = 'manual';
    perform _exigir(d is not null, 'Solo se anulan movimientos vigentes registrados a mano. Si lo generó un recibo o un conteo, anula ese documento.');
  elsif p_entidad = 'recibo' then
    select fecha into d from recibos where id = p_id and estado = 'vigente';
  elsif p_entidad = 'conteo' then
    select fecha into d from conteos where id = p_id and estado <> 'anulado';
  elsif p_entidad = 'arqueo' then
    select fecha into d from arqueos where id = p_id and estado <> 'anulado';
  end if;
  perform _exigir(d is not null, 'Registro no encontrado o ya anulado.');
  perform _exigir(not _mes_cerrado(d), 'El mes está cerrado: no se anula. Registra un ajuste con fecha del mes abierto que apunte al original.');
  perform _exigir(not exists (select 1 from anulaciones where entidad = p_entidad and registro = p_id and estado = 'solicitada'), 'Ya hay una solicitud de anulación pendiente.');
  insert into anulaciones (entidad, registro, motivo, solicitado_por) values (p_entidad, p_id, trim(p_motivo), me) returning id into r;
  return r;
end $$;

create or replace function public.resolver_anulacion(p_id uuid, p_aprobar boolean, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; a anulaciones;
begin
  me := _actor(array['aprobador']);
  select * into a from anulaciones where id = p_id for update;
  perform _exigir(found and a.estado = 'solicitada', 'Esta solicitud ya fue resuelta.');
  perform _exigir(a.solicitado_por <> me, 'La anulación debe aprobarla una persona distinta de quien la pidió.');
  if not p_aprobar then
    perform _exigir(length(trim(coalesce(p_nota, ''))) >= 5, 'Indica por qué se rechaza.');
    update anulaciones set estado = 'rechazada', resuelto_por = me, resuelto_at = now(), nota = trim(p_nota) where id = p_id;
    return;
  end if;
  if a.entidad = 'movimiento' then
    update movimientos set estado = 'anulado', anulacion_id = a.id where id = a.registro;
  elsif a.entidad = 'recibo' then
    update recibos set estado = 'anulado', anulacion_id = a.id where id = a.registro;
    update movimientos set estado = 'anulado', anulacion_id = a.id where recibo_id = a.registro and estado <> 'anulado';
  elsif a.entidad = 'conteo' then
    update conteos set estado = 'anulado', anulacion_id = a.id where id = a.registro;
    update movimientos set estado = 'anulado', anulacion_id = a.id where conteo_id = a.registro and origen = 'conteo' and estado <> 'anulado';
  elsif a.entidad = 'arqueo' then
    update arqueos set estado = 'anulado', anulacion_id = a.id where id = a.registro;
  end if;
  update anulaciones set estado = 'aprobada', resuelto_por = me, resuelto_at = now(), nota = nullif(trim(p_nota), '') where id = p_id;
end $$;

-- ---------- custodia y arqueo ----------
create or replace function public.saldo_custodia(p_custodia int, p_fecha date) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(importe), 0)::bigint from v_asientos where custodia_id = p_custodia and fecha <= p_fecha and ve_tesoreria()
$$;

create or replace function public.registrar_arqueo(p_fecha date, p_custodia int, p_contado bigint, p_nota text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(array['tesorero','secretario','aprobador']);
  perform _exigir_periodo(p_fecha);
  perform _exigir(exists (select 1 from custodias where id = p_custodia), 'Custodia no válida.');
  insert into arqueos (folio, fecha, custodia_id, contado, saldo_calculado, nota, persona1_id)
  values (_folio('arqueo'), p_fecha, p_custodia, p_contado, saldo_custodia(p_custodia, p_fecha), nullif(trim(p_nota), ''), me) returning id into r;
  return r;
end $$;

create or replace function public.confirmar_arqueo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid; a arqueos;
begin
  me := _actor(array['tesorero','secretario','aprobador','revisor','contador']);
  select * into a from arqueos where id = p_id for update;
  perform _exigir(found and a.estado = 'por_confirmar', 'Este arqueo no está esperando confirmación.');
  perform _exigir(a.persona1_id <> me, 'El arqueo lo confirma una segunda persona.');
  update arqueos set persona2_id = me, persona2_at = now(), estado = 'confirmado' where id = p_id;
end $$;

-- ---------- cartola (cuando exista cuenta de la iglesia) ----------
create or replace function public.importar_cartola(p_custodia int, p_lineas jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid; x jsonb; n int := 0; lote uuid := gen_random_uuid(); h text;
begin
  me := _actor(array['tesorero']);
  perform _exigir(exists (select 1 from custodias where id = p_custodia and tipo in ('cuenta_iglesia','cuenta_personal')), 'Elige la cuenta de la cartola.');
  for x in select * from jsonb_array_elements(p_lineas) loop
    h := encode(extensions.digest(p_custodia || '|' || (x ->> 'fecha') || '|' || (x ->> 'monto') || '|' || coalesce(x ->> 'descripcion', '') || '|' || coalesce(x ->> 'documento', '') || '|' || coalesce(x ->> 'n', '1'), 'sha256'), 'hex');
    insert into cartola_lineas (custodia_id, fecha, descripcion, documento, monto, saldo, huella, lote, importado_por)
    values (p_custodia, (x ->> 'fecha')::date, coalesce(x ->> 'descripcion', ''), x ->> 'documento', (x ->> 'monto')::bigint, (x ->> 'saldo')::bigint, h, lote, me)
    on conflict (huella) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

create or replace function public.conciliar(p_mov uuid, p_linea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m movimientos; l cartola_lineas; imp bigint;
begin
  perform _actor(array['tesorero']);
  select * into m from movimientos where id = p_mov;
  select * into l from cartola_lineas where id = p_linea for update;
  perform _exigir(m.id is not null and m.estado in ('vigente','por_aprobar') and not m.conciliado, 'Movimiento no disponible para conciliar.');
  perform _exigir(l.id is not null and l.movimiento_id is null and not l.ignorada, 'Línea de cartola no disponible.');
  imp := case when m.tipo = 'traspaso' and m.custodia_destino_id = l.custodia_id then m.monto
              when m.tipo = 'traspaso' then -m.monto
              when m.tipo = 'ingreso' then m.monto when m.tipo = 'egreso' then -m.monto else m.signo * m.monto end;
  perform _exigir(l.custodia_id in (m.custodia_id, m.custodia_destino_id), 'El movimiento no es de esta cuenta.');
  perform _exigir(imp = l.monto, 'Los montos no coinciden.');
  update cartola_lineas set movimiento_id = p_mov where id = p_linea;
  update movimientos set conciliado = true where id = p_mov;
end $$;

create or replace function public.desconciliar(p_linea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l cartola_lineas;
begin
  perform _actor(array['tesorero']);
  select * into l from cartola_lineas where id = p_linea for update;
  perform _exigir(l.movimiento_id is not null, 'La línea no está conciliada.');
  update movimientos set conciliado = false where id = l.movimiento_id;
  update cartola_lineas set movimiento_id = null where id = p_linea;
end $$;

create or replace function public.ignorar_linea(p_linea uuid, p_nota text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _actor(array['tesorero']);
  perform _exigir(length(trim(coalesce(p_nota, ''))) >= 5, 'Explica por qué se ignora la línea.');
  update cartola_lineas set ignorada = true, nota = trim(p_nota) where id = p_linea and movimiento_id is null;
end $$;

-- ---------- respaldos (A6) ----------
create or replace function public.adjuntar(p_entidad text, p_entidad_id uuid, p_path text, p_nombre text, p_mime text, p_bytes int,
  p_sha256 text, p_tipo_doc text default 'otro', p_numero text default null, p_emisor text default null, p_fecha_doc date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid; ok boolean;
begin
  me := _actor(array['tesorero','secretario','receptor','contador','aprobador','revisor']);
  perform _exigir(p_path like p_entidad || '/' || p_entidad_id || '/%', 'Ruta de archivo no válida.');
  perform _exigir(exists (select 1 from storage.objects where bucket_id = 'respaldos' and name = p_path), 'El archivo no se subió.');
  perform _exigir(p_entidad not in ('recibo','persona') or ve_aportes(), 'No tienes acceso a estos datos.');
  execute format('select exists (select 1 from public.%I where id = $1)', case p_entidad
      when 'movimiento' then 'movimientos' when 'recibo' then 'recibos' when 'conteo' then 'conteos' when 'acuerdo' then 'acuerdos'
      when 'arqueo' then 'arqueos' when 'cierre' then 'cierres' when 'obligacion' then 'obligaciones' when 'persona' then 'personas'
      when 'observacion' then 'observaciones' end) into ok using p_entidad_id;
  perform _exigir(ok, 'El registro al que se adjunta no existe.');
  insert into adjuntos (entidad, entidad_id, path, nombre, mime, bytes, sha256, tipo_doc, numero, emisor, fecha_doc, subido_por)
  values (p_entidad, p_entidad_id, p_path, left(p_nombre, 200), p_mime, p_bytes, lower(p_sha256), coalesce(p_tipo_doc, 'otro'),
          nullif(trim(p_numero), ''), nullif(trim(p_emisor), ''), p_fecha_doc, me) returning id into r;
  return r;
end $$;

-- ---------- lectura mínima (S8, S9) ----------
-- Conteos esperando al segundo contador, sin montos: el segundo cuenta a ciegas
create or replace function public.conteos_por_confirmar()
returns table (id uuid, folio int, fecha date, reunion text, hubo_ofrenda boolean, destino text, destinatario_id uuid,
               fondo_id int, contador1_id uuid, contador1_at timestamptz, registrado_at timestamptz, tardio boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.folio, c.fecha, c.reunion, c.hubo_ofrenda, c.destino, c.destinatario_id, c.fondo_id, c.contador1_id, c.contador1_at, c.registrado_at, c.tardio
    from conteos c where c.estado = 'por_confirmar' and es_staff() order by c.folio desc
$$;

-- Arqueos que esperan a la segunda persona, sin el saldo del sistema: quien solo cuenta ofrendas no ve saldos
create or replace function public.arqueos_por_confirmar()
returns table (id uuid, folio int, fecha date, custodia_id int, contado bigint, nota text, persona1_id uuid, estado text, registrado_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.folio, a.fecha, a.custodia_id, a.contado, a.nota, a.persona1_id, a.estado, a.registrado_at
    from arqueos a where a.estado = 'por_confirmar' and es_staff() order by a.folio desc
$$;

-- Nombres del equipo (sin correo, RUT ni roles) para quien no ve las fichas de personas
create or replace function public.equipo() returns table (id uuid, nombre text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre from personas p
   where es_staff() and (p.roles && array['admin','tesorero','contador','receptor','secretario','aprobador','revisor']
                         or exists (select 1 from conteos c where c.destinatario_id = p.id))
   order by p.nombre
$$;

-- ---------- cierre mensual (principio 6, A3) ----------
create or replace function public.pendientes(p_periodo text)
returns table (tipo text, entidad text, id uuid, folio int, fecha date, detalle text, monto bigint, justificacion text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _exigir(ve_tesoreria(), 'Sin acceso.');
  return query
    select 'sin_respaldo', 'movimiento', m.id, m.folio, m.fecha, m.glosa, m.monto, m.justificacion
      from movimientos m where to_char(m.fecha, 'YYYY-MM') = p_periodo and m.estado in ('vigente','por_aprobar')
       and m.tipo in ('ingreso','egreso') and not _tiene_respaldo(m)
    union all
    select 'sin_aprobacion', 'movimiento', m.id, m.folio, m.fecha, m.glosa, m.monto, null
      from movimientos m where to_char(m.fecha, 'YYYY-MM') = p_periodo and m.estado = 'por_aprobar'
    union all
    select 'sin_confirmacion', 'movimiento', m.id, m.folio, m.fecha, m.glosa, m.monto, m.justificacion
      from movimientos m where to_char(m.fecha, 'YYYY-MM') = p_periodo and m.estado in ('vigente','por_aprobar') and m.entrega_estado = 'por_confirmar'
    union all
    select 'conteo_abierto', 'conteo', c.id, c.folio, c.fecha, c.reunion,
           case when c.estado = 'por_confirmar' and c.contador1_id is distinct from mi_persona() then null else c.efectivo + c.transferencias end, null
      from conteos c where to_char(c.fecha, 'YYYY-MM') = p_periodo and c.estado in ('por_confirmar','confirmado')
    union all
    select 'anulacion_pendiente', a.entidad, a.registro, null::int, (a.solicitado_at at time zone 'America/Santiago')::date, a.motivo, null::bigint, null
      from anulaciones a where a.estado = 'solicitada' and to_char(coalesce(
        (select x.fecha from movimientos x where x.id = a.registro), (select x.fecha from recibos x where x.id = a.registro),
        (select x.fecha from conteos x where x.id = a.registro), (select x.fecha from arqueos x where x.id = a.registro)), 'YYYY-MM') = p_periodo
    union all
    select 'arqueo_sin_segunda_firma', 'arqueo', q.id, q.folio, q.fecha, 'Arqueo', q.contado, null
      from arqueos q where to_char(q.fecha, 'YYYY-MM') = p_periodo and q.estado = 'por_confirmar'
    union all
    -- Art. 22 d) y e): un préstamo o una hipoteca vigentes sin su acuerdo de asamblea, cada mes hasta que se enlace.
    select 'deuda_sin_acuerdo', 'obligacion', o.id, null::int, o.inicio, o.nombre, o.monto, o.justificacion_acuerdo
      from obligaciones o where o.activa and o.tipo in ('prestamo','hipoteca') and o.acuerdo_id is null
       and o.inicio < case when p_periodo ~ '^\d{4}-(0[1-9]|1[0-2])$' then (p_periodo || '-01')::date + interval '1 month' end;
end $$;

create or replace function public._sello(p_periodo text) returns text
language sql stable security definer set search_path = public, extensions set "TimeZone" = 'UTC' as $$
  select encode(extensions.digest(p_periodo || E'\n' || coalesce(string_agg(concat_ws(';', m.folio, m.fondo_id, m.fondo_destino_id, m.tipo, m.signo,
      m.categoria_id, m.monto, m.fecha, m.custodia_id, m.custodia_destino_id, m.persona_id, m.estado, m.created_by, m.aprobado_por,
      to_char(m.registrado_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), m.corrige_id, m.recibo_id, m.conteo_id), E'\n' order by m.folio), ''), 'sha256'), 'hex')
  from movimientos m where to_char(m.fecha, 'YYYY-MM') = p_periodo
$$;

create or replace function public._resumen(p_periodo text) returns jsonb
language sql stable security definer set search_path = public as $$
  with d as (select (p_periodo || '-01')::date as d1, ((p_periodo || '-01')::date + interval '1 month')::date as d2),
  a as (select x.*, coalesce(c.nombre, case x.tipo when 'traspaso' then case when x.importe > 0 then 'Traspasos recibidos' else 'Traspasos enviados' end else 'Ajustes' end) as concepto
          from v_asientos x left join categorias c on c.id = x.categoria_id)
  select jsonb_build_object(
    'periodo', p_periodo,
    'fondos', (select coalesce(jsonb_agg(jsonb_build_object(
        'fondo', f.nombre,
        'inicial', (select coalesce(sum(importe), 0) from a, d where a.fondo_id = f.id and a.fecha < d.d1),
        'entradas', (select coalesce(sum(importe), 0) from a, d where a.fondo_id = f.id and a.fecha >= d.d1 and a.fecha < d.d2 and importe > 0),
        'salidas', (select coalesce(-sum(importe), 0) from a, d where a.fondo_id = f.id and a.fecha >= d.d1 and a.fecha < d.d2 and importe < 0),
        'final', (select coalesce(sum(importe), 0) from a, d where a.fondo_id = f.id and a.fecha < d.d2),
        'conceptos', (select coalesce(jsonb_agg(jsonb_build_object('concepto', concepto, 'total', total) order by total desc), '[]') from
           (select concepto, sum(importe) as total from a, d where a.fondo_id = f.id and a.fecha >= d.d1 and a.fecha < d.d2 group by concepto) s)
      ) order by f.id), '[]') from fondos f),
    'custodias', (select coalesce(jsonb_agg(jsonb_build_object('custodia', cu.nombre,
        'final', (select coalesce(sum(importe), 0) from a, d where a.custodia_id = cu.id and a.fecha < d.d2)) order by cu.id), '[]') from custodias cu),
    'obligaciones', (select coalesce(jsonb_agg(jsonb_build_object('nombre', o.nombre, 'monto', o.monto, 'saldo', _saldo_obligacion(o.id)) order by o.created_at), '[]')
        from obligaciones o where o.activa))
$$;

create or replace function public.preparar_cierre(p_periodo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid; c config; d1 date; ant text; n int; pj jsonb; s text; res jsonb;
begin
  me := _actor(array['tesorero']);
  perform _exigir(p_periodo ~ '^\d{4}-(0[1-9]|1[0-2])$', 'Período no válido (AAAA-MM).');
  select * into c from config;
  d1 := (p_periodo || '-01')::date;
  perform _exigir(c.fecha_inicio is not null and d1 >= date_trunc('month', c.fecha_inicio)::date, 'El período es anterior al inicio del sistema.');
  perform _exigir((d1 + interval '1 month')::date <= _hoy(), 'El mes aún no termina.');
  ant := to_char(d1 - interval '1 month', 'YYYY-MM');
  perform _exigir(d1 = date_trunc('month', c.fecha_inicio)::date or _mes_cerrado((d1 - interval '1 month')::date), 'Primero hay que cerrar ' || ant || '.');
  perform _exigir(not _mes_cerrado(d1), 'Ese mes ya está cerrado.');
  select count(*) into n from pendientes(p_periodo) p where p.justificacion is null;
  perform _exigir(n = 0, 'No se puede cerrar: hay ' || n || ' pendiente(s) sin resolver ni justificar.');
  select coalesce(jsonb_agg(to_jsonb(p)), '[]') into pj from pendientes(p_periodo) p;
  s := _sello(p_periodo); res := _resumen(p_periodo);
  insert into cierres (periodo, estado, resumen, pendientes, sello, preparado_por)
  values (p_periodo, 'preparado', res, pj, s, me)
  on conflict (periodo) do update set resumen = excluded.resumen, pendientes = excluded.pendientes, sello = excluded.sello,
     preparado_por = excluded.preparado_por, preparado_at = now();
  return jsonb_build_object('periodo', p_periodo, 'sello', s, 'resumen', res);
end $$;

create or replace function public.cerrar_mes(p_periodo text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid; c cierres; n int;
begin
  me := _actor(array['aprobador']);
  select * into c from cierres where periodo = p_periodo for update;
  perform _exigir(found and c.estado = 'preparado', 'El tesorero debe preparar el cierre primero.');
  perform _exigir(c.preparado_por <> me, 'El tesorero no cierra solo: cierra un aprobador distinto de quien preparó el cierre.');
  select count(*) into n from pendientes(p_periodo) p where p.justificacion is null;
  perform _exigir(n = 0, 'Aparecieron pendientes nuevos. El tesorero debe preparar el cierre otra vez.');
  perform _exigir(_sello(p_periodo) = c.sello, 'Hubo cambios desde que se preparó el cierre. El tesorero debe prepararlo otra vez.');
  update cierres set estado = 'cerrado', cerrado_por = me, cerrado_at = now(), resumen = _resumen(p_periodo) where periodo = p_periodo;
  return c.sello;
end $$;

create or replace function public.publicar_cierre(p_periodo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _actor(array['aprobador','tesorero']);
  update cierres set publicado = true, publicado_at = now() where periodo = p_periodo and estado = 'cerrado' and not publicado;
  perform _exigir(found, 'Solo se publica un mes cerrado que no esté publicado.');
end $$;

create or replace function public.verificar_sello(p_periodo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c cierres; s text;
begin
  perform _exigir(ve_tesoreria(), 'Sin acceso.');
  select * into c from cierres where periodo = p_periodo;
  perform _exigir(found, 'Ese mes no tiene cierre.');
  s := _sello(p_periodo);
  return jsonb_build_object('periodo', p_periodo, 'guardado', c.sello, 'calculado', s, 'coincide', s = c.sello);
end $$;

-- ---------- observaciones de la comisión revisora ----------
create or replace function public.crear_observacion(p_entidad text, p_referencia text, p_texto text, p_prioridad text default 'media',
  p_responsable uuid default null, p_fecha_limite date default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(array['revisor']);
  insert into observaciones (entidad, referencia, texto, prioridad, responsable_id, fecha_limite, created_by)
  values (p_entidad, nullif(trim(p_referencia), ''), trim(p_texto), coalesce(p_prioridad, 'media'), p_responsable, p_fecha_limite, me) returning id into r;
  return r;
end $$;

-- Tesorería responde; la comisión cambia el estado (aclarada o por ajustar). El historial no se borra.
create or replace function public.responder_observacion(p_id uuid, p_texto text, p_estado text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(array['revisor','tesorero','secretario','aprobador','receptor']);
  perform _exigir(exists (select 1 from observaciones where id = p_id), 'Observación no encontrada.');
  perform _exigir(p_estado is null or tiene_rol('revisor'), 'Solo la comisión revisora cambia el estado de una observación.');
  insert into observacion_respuestas (observacion_id, texto, estado_nuevo, autor_id) values (p_id, trim(p_texto), p_estado, me) returning id into r;
  if p_estado is not null then update observaciones set estado = p_estado where id = p_id; end if;
  return r;
end $$;

-- ---------- consentimiento de la propia persona ----------
-- La persona responde por sí misma, con su usuario: nadie puede aceptar por otra. No exige segundo factor (es el primer ingreso).
create or replace function public.responder_consentimiento(p_version text, p_sha256 text, p_acepta boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid;
begin
  me := _actor(null, false);
  perform _exigir((select tipo from personas where id = me) = 'persona', 'Solo una persona responde por sus datos.');
  perform _exigir(length(trim(coalesce(p_version, ''))) between 1 and 20, 'Falta la versión del aviso.');
  perform _exigir(p_acepta is not null, 'Elige si aceptas o no.');
  insert into consentimientos (persona_id, version, texto_sha256, decision)
    values (me, trim(p_version), lower(coalesce(p_sha256, '')), case when p_acepta then 'acepta' else 'rechaza' end) returning id into r;
  if p_acepta then
    update personas set consentimiento = true, consentimiento_fecha = _hoy(),
      consentimiento_medio = left('Aceptado por la persona en la app (aviso ' || trim(p_version) || ')', 120) where id = me;
  end if;
  return r;
end $$;

-- Retirar es tan simple como aceptar. Los datos no se borran aquí: tesorería ve el retiro y hace «Retirar datos» con la persona.
create or replace function public.retirar_consentimiento() returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; u consentimientos; r uuid;
begin
  me := _actor(null, false);
  select * into u from consentimientos where persona_id = me order by created_at desc, id desc limit 1;
  perform _exigir(found and u.decision = 'acepta', 'No tienes un consentimiento vigente que retirar.');
  insert into consentimientos (persona_id, version, texto_sha256, decision) values (me, u.version, u.texto_sha256, 'retira') returning id into r;
  return r;
end $$;

-- ---------- carga inicial ----------
-- p_filas: [{"fecha":"2024-11-03","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":85000,
--            "glosa":"...","medio":"efectivo","custodia":"Caja tesorería","folio_original":"OF-123"}, ...]
-- Valida una fila de la historia y la devuelve normalizada. Lanza el error de la fila si no sirve.
create or replace function public._fila_historia(x jsonb, i int) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare c config; f int; fn text; t text; cat int; cu int; d date; m numeric; ap date; med text;
begin
  select * into c from config;
  perform _exigir(jsonb_typeof(x) = 'object', 'Fila ' || i || ': no tiene el formato de una fila.');
  t := lower(trim(coalesce(x ->> 'tipo', '')));
  select id, nombre into f, fn from fondos where lower(nombre) = lower(trim(x ->> 'fondo')) or clave = lower(trim(x ->> 'fondo'));
  perform _exigir(f is not null, 'Fila ' || i || ': fondo desconocido «' || coalesce(x ->> 'fondo', '') || '».');
  perform _exigir(t in ('ingreso','egreso'), 'Fila ' || i || ': el tipo debe ser ingreso o egreso.');
  select id into cat from categorias where tipo = t and lower(nombre) = lower(trim(x ->> 'categoria'));
  perform _exigir(cat is not null, 'Fila ' || i || ': categoría desconocida «' || coalesce(x ->> 'categoria', '') || '».');
  if coalesce(trim(x ->> 'custodia'), '') <> '' then
    select id into cu from custodias where lower(nombre) = lower(trim(x ->> 'custodia'));
    perform _exigir(cu is not null, 'Fila ' || i || ': custodia desconocida «' || (x ->> 'custodia') || '». Créala antes de importar.');
  end if;
  med := lower(coalesce(nullif(trim(x ->> 'medio'), ''), 'otro'));
  perform _exigir(med in ('efectivo','transferencia','deposito','cheque','otro'), 'Fila ' || i || ': medio desconocido «' || (x ->> 'medio') || '».');
  begin d := (x ->> 'fecha')::date; exception when others then d := null; end;
  perform _exigir(d is not null, 'Fila ' || i || ': falta la fecha o no es una fecha válida.');
  perform _exigir(d >= date '2000-01-01', 'Fila ' || i || ': la fecha ' || to_char(d, 'DD-MM-YYYY') || ' es anterior al año 2000. Revisa el año.');
  perform _exigir(c.fecha_inicio is not null, 'Falta fijar la fecha de inicio del sistema en Configuración.');
  perform _exigir(d < c.fecha_inicio, 'Fila ' || i || ': la fecha ' || to_char(d, 'DD-MM-YYYY') || ' no es anterior al inicio del registro oficial ('
                  || to_char(c.fecha_inicio, 'DD-MM-YYYY') || ').');
  -- S2: la historia parte después del saldo de apertura de su fondo; si no, el mismo dinero se cuenta dos veces
  select max(fecha) into ap from movimientos where origen = 'apertura' and fondo_id = f and estado <> 'anulado';
  perform _exigir(ap is null or d > ap, 'Fila ' || i || ': el fondo ' || fn || ' tiene saldo de apertura al ' || to_char(ap, 'DD-MM-YYYY')
                  || '. La historia debe ser posterior a esa fecha para no contar dos veces el mismo dinero.');
  begin m := (x ->> 'monto')::numeric; exception when others then m := null; end;
  perform _exigir(m is not null and m <> 0, 'Fila ' || i || ': el monto falta o no es un número.');
  perform _exigir(m = round(m), 'Fila ' || i || ': el monto debe ser en pesos, sin decimales.');
  perform _exigir(abs(m) <= 99999999999, 'Fila ' || i || ': el monto es demasiado grande. Revisa los ceros.');
  perform _exigir(char_length(coalesce(x ->> 'glosa', '')) <= 300, 'Fila ' || i || ': la glosa supera los 300 caracteres.');
  perform _exigir(char_length(coalesce(x ->> 'folio_original', '')) <= 40, 'Fila ' || i || ': el folio original supera los 40 caracteres.');
  return jsonb_build_object('fondo', f, 'fondo_nombre', fn, 'tipo', t, 'categoria', cat, 'custodia', cu, 'fecha', d, 'monto', abs(m)::bigint,
    'medio', med, 'glosa', coalesce(nullif(trim(x ->> 'glosa'), ''), 'Historia importada'), 'folio_original', x ->> 'folio_original',
    'cliente', md5('hist|' || x::text)::uuid);   -- volver a importar la misma fila no la duplica
end $$;

-- D10 y S10: revisa el archivo completo sin escribir nada. Devuelve filas nuevas, repetidas, errores y totales por fondo.
create or replace function public.revisar_historia(p_filas jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare x jsonb; r jsonb; i int := 0; errores jsonb := '[]'; validas jsonb := '[]'; vistos uuid[] := '{}'; rep int := 0; k uuid;
begin
  perform _actor(array['tesorero']);
  perform _exigir(jsonb_typeof(p_filas) = 'array' and jsonb_array_length(p_filas) > 0, 'El archivo no tiene filas.');
  perform _exigir(not (select historia_cerrada from config), 'La carga histórica ya se cerró.');
  for x in select * from jsonb_array_elements(p_filas) loop
    i := i + 1;
    begin
      r := _fila_historia(x, i);
      k := (r ->> 'cliente')::uuid;
      if k = any(vistos) or exists (select 1 from movimientos where cliente_id = k) then rep := rep + 1;
      else vistos := vistos || k; validas := validas || r;
      end if;
    exception when sqlstate 'P0001' then
      errores := errores || jsonb_build_object('fila', i, 'mensaje', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('filas', i, 'nuevas', jsonb_array_length(validas), 'repetidas', rep,
    'total_errores', jsonb_array_length(errores),
    'errores', coalesce((select jsonb_agg(e) from (select e from jsonb_array_elements(errores) e limit 50) z), '[]'),
    'fondos', coalesce((select jsonb_agg(jsonb_build_object('fondo', fn, 'filas', n, 'ingresos', ing, 'egresos', egr, 'neto', ing - egr,
                                                            'desde', desde, 'hasta', hasta) order by fn)
                        from (select v ->> 'fondo_nombre' as fn, count(*) as n,
                                     coalesce(sum((v ->> 'monto')::bigint) filter (where v ->> 'tipo' = 'ingreso'), 0) as ing,
                                     coalesce(sum((v ->> 'monto')::bigint) filter (where v ->> 'tipo' = 'egreso'), 0) as egr,
                                     min((v ->> 'fecha')::date) as desde, max((v ->> 'fecha')::date) as hasta
                              from jsonb_array_elements(validas) v group by 1) z), '[]'));
end $$;

-- p_filas: [{"fecha":"2024-11-03","fondo":"General","tipo":"ingreso","categoria":"Ofrenda del culto","monto":85000,
--            "glosa":"...","medio":"efectivo","custodia":"Caja tesorería","folio_original":"OF-123"}, ...]
-- S10: todo o nada. Si una fila tiene error no se escribe ninguna. S1: el folio se pide solo para filas nuevas, así reimportar no deja huecos.
create or replace function public.importar_historia(p_filas jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid; x jsonb; r jsonb; n int := 0; i int := 0; rev jsonb;
begin
  me := _actor(array['tesorero']);
  perform pg_advisory_xact_lock(7313);   -- una importación a la vez
  rev := revisar_historia(p_filas);
  perform _exigir((rev ->> 'total_errores')::int = 0, 'No se importó nada: ' || (rev ->> 'total_errores') || ' fila(s) con error. La primera: '
                  || coalesce(rev -> 'errores' -> 0 ->> 'mensaje', ''));
  for x in select * from jsonb_array_elements(p_filas) loop
    i := i + 1;
    r := _fila_historia(x, i);
    continue when exists (select 1 from movimientos where cliente_id = (r ->> 'cliente')::uuid);
    insert into movimientos (folio, fondo_id, tipo, categoria_id, monto, fecha, medio, custodia_id, glosa, origen, folio_original, estado, created_by, cliente_id)
    values (_folio('movimiento'), (r ->> 'fondo')::int, r ->> 'tipo', (r ->> 'categoria')::int, (r ->> 'monto')::bigint, (r ->> 'fecha')::date,
            r ->> 'medio', (r ->> 'custodia')::int, r ->> 'glosa', 'importado', r ->> 'folio_original', 'vigente', me, (r ->> 'cliente')::uuid);
    n := n + 1;
  end loop;
  return n;
end $$;

-- S2: el saldo de apertura es el punto de partida de la historia de su fondo, no un saldo al corte que se suma encima
create or replace function public.cargar_apertura(p_fondo int, p_custodia int, p_monto bigint, p_fecha date) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid; r uuid; h date;
begin
  me := _actor(array['tesorero']);
  perform _exigir(p_monto <> 0, 'El saldo de apertura no puede ser cero.');
  perform pg_advisory_xact_lock(7313);
  select max(fecha) into h from movimientos where origen = 'importado' and fondo_id = p_fondo and estado <> 'anulado';
  perform _exigir(h is null or p_fecha < (select min(fecha) from movimientos where origen = 'importado' and fondo_id = p_fondo and estado <> 'anulado'),
    'Este fondo ya tiene historia importada hasta el ' || to_char(h, 'DD-MM-YYYY') || '. Su saldo de apertura debe ser anterior a la historia: '
    || 'cargarlo al corte contaría dos veces el mismo dinero. Para repartir el saldo entre caja y cuentas, usa traspasos entre custodias.');
  insert into movimientos (folio, fondo_id, tipo, signo, categoria_id, monto, fecha, medio, custodia_id, glosa, origen, estado, created_by)
  values (_folio('movimiento'), p_fondo, 'ajuste', sign(p_monto)::smallint, (select id from categorias where clave = 'saldo_apertura'), abs(p_monto), p_fecha,
          'otro', p_custodia, 'Saldo de apertura', 'apertura', 'vigente', me) returning id into r;
  return r;
end $$;

-- S3: cierra la carga histórica un aprobador que no cargó ninguna parte de ella
create or replace function public.cerrar_historia() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid;
begin
  me := _actor(array['aprobador']);
  perform _exigir(not (select historia_cerrada from config), 'La carga histórica ya se cerró.');
  perform _exigir(not exists (select 1 from movimientos where origen in ('importado','apertura') and created_by = me),
    'Cargaste parte de esta historia con tu usuario: la debe revisar y cerrar otro aprobador.');
  update config set historia_cerrada = true, updated_at = now() where id = 1;
end $$;

-- ---------- aportante y congregación ----------
create or replace function public.estado_cuenta(p_persona uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := mi_persona(); t uuid; hoy date := _hoy();
begin
  perform _exigir(me is not null, 'Tu usuario no está habilitado.');
  t := coalesce(p_persona, me);
  perform _exigir(t = me or ve_aportes(), 'Solo puedes ver tus propios aportes.');
  return jsonb_build_object(
    'persona', (select nombre from personas where id = t),
    'compromisos', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'fondo', f.nombre, 'cuota', c.cuota, 'periodicidad', c.periodicidad,
        'inicio', c.inicio, 'fin', c.fin, 'activo', c.activo,
        'esperado', c.cuota * greatest(0, case c.periodicidad
            when 'mensual' then (extract(year from age(date_trunc('month', least(hoy, coalesce(c.fin, hoy))), date_trunc('month', c.inicio))) * 12
                                 + extract(month from age(date_trunc('month', least(hoy, coalesce(c.fin, hoy))), date_trunc('month', c.inicio))) + 1)::int
            when 'anual' then extract(year from age(least(hoy, coalesce(c.fin, hoy)), c.inicio))::int + 1
            when 'semanal' then ((least(hoy, coalesce(c.fin, hoy)) - c.inicio) / 7) + 1
            when 'quincenal' then ((least(hoy, coalesce(c.fin, hoy)) - c.inicio) / 15) + 1
            else 1 end * (case when c.inicio > hoy then 0 else 1 end)),
        'pagado', (select coalesce(sum(r.monto), 0) from recibos r where r.compromiso_id = c.id and r.estado = 'vigente' and r.clase = 'cuota')
      ) order by c.inicio), '[]') from compromisos c join fondos f on f.id = c.fondo_id where c.persona_id = t),
    'recibos', (select coalesce(jsonb_agg(jsonb_build_object('folio', r.folio, 'fecha', r.fecha, 'clase', r.clase, 'periodo', r.periodo_cuota,
        'monto', r.monto, 'medio', r.medio, 'estado', r.estado, 'codigo', r.codigo) order by r.fecha desc, r.folio desc), '[]')
        from recibos r where r.persona_id = t));
end $$;

-- Entregas a mi nombre que esperan mi confirmación (quien recibe puede no tener acceso al libro)
create or replace function public.mis_entregas() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'folio', m.folio, 'fecha', m.fecha, 'monto', m.monto, 'glosa', m.glosa) order by m.fecha), '[]')
  from movimientos m where m.persona_id = mi_persona() and m.entrega_estado = 'por_confirmar' and m.estado in ('vigente','por_aprobar')
$$;

-- Resumen publicado: solo cifras agregadas, sin nombres
create or replace function public.resumen_publico() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('iglesia', (select iglesia from config),
    'meses', (select coalesce(jsonb_agg(jsonb_build_object('periodo', periodo, 'sello', sello, 'cerrado_at', cerrado_at, 'resumen', resumen) order by periodo desc), '[]')
              from cierres where estado = 'cerrado' and publicado))
$$;

-- Recibo verificable: el código del recibo abre su registro (sin datos de la persona)
create or replace function public.verificar_recibo(p_codigo text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('iglesia', (select iglesia from config), 'folio', r.folio, 'fecha', r.fecha, 'clase', r.clase,
         'periodo', r.periodo_cuota, 'monto', r.monto, 'medio', r.medio, 'estado', r.estado, 'registrado_at', r.registrado_at)
  from recibos r where r.codigo = upper(trim(p_codigo))
$$;

-- ---------- verificación de integridad (A2, prueba 10) ----------
-- 1) recalcula la cadena de la bitácora; 2) reconstruye cada registro desde la bitácora y lo compara con la tabla.
create or replace function public.verificar_integridad()
returns table (problema text, tabla text, registro text, detalle text)
language plpgsql stable security definer set search_path = public, extensions set "TimeZone" = 'UTC' as $$
declare b bitacora; prev text := null; t text; x record; st jsonb; act jsonb; e record; k text; enc boolean;
begin
  perform _actor(array['admin','tesorero','aprobador','revisor'], false);
  for b in select * from bitacora order by id loop
    if b.hash_prev is distinct from prev or b.hash <> encode(extensions.digest(coalesce(prev, '') || '|' || to_char(b.ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || b.tabla || '|' || coalesce(b.registro, '') || '|' || b.accion || '|' || coalesce(b.datos::text, ''), 'sha256'), 'hex') then
      problema := 'bitacora_alterada'; tabla := 'bitacora'; registro := b.id::text;
      detalle := 'La huella del registro ' || b.id || ' de la bitácora no coincide con su contenido o con el anterior.';
      return next;
    end if;
    prev := b.hash;
  end loop;
  foreach t in array array['config','fondos','personas','custodias','categorias','acuerdos','compromisos','obligaciones','cuotas_obligacion',
                           'anulaciones','conteos','recibos','movimientos','arqueos','cierres','observaciones','observacion_respuestas',
                           'cartola_lineas','adjuntos','metas','consentimientos','bienes'] loop
    for x in execute format('select coalesce(to_jsonb(z) ->> ''id'', to_jsonb(z) ->> ''serie'') as k, to_jsonb(z) as j from public.%I z', t) loop
      st := null; enc := false;
      for e in select accion, datos from bitacora where bitacora.tabla = t and bitacora.registro = x.k order by id loop
        enc := true;
        if e.accion = 'INSERT' then st := e.datos;
        elsif st is not null then
          for k in select jsonb_object_keys(e.datos) loop st := st || jsonb_build_object(k, e.datos -> k -> 1); end loop;
        end if;
      end loop;
      if not enc then
        problema := 'sin_bitacora'; tabla := t; registro := x.k; detalle := 'Registro creado por fuera del sistema.'; return next;
      elsif st is not null then
        -- Una columna agregada después de que el registro se creó no está en su bitácora. Mientras siga vacía no es una alteración:
        -- se compara sin ella. En cuanto alguien la llena, el cambio queda en la bitácora como cualquier otro.
        select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into act from jsonb_each(x.j) where st ? key or value <> 'null'::jsonb;
        if st <> act then
          problema := 'registro_alterado'; tabla := t; registro := x.k;
          detalle := 'Campos distintos a lo registrado: ' || (select string_agg(key, ', ') from jsonb_each(act) where (st -> key) is distinct from value);
          return next;
        end if;
      end if;
    end loop;
    for x in select distinct bt.registro as k from bitacora bt where bt.tabla = t and bt.accion = 'INSERT' loop
      execute format('select exists (select 1 from public.%I z where coalesce(to_jsonb(z) ->> ''id'', to_jsonb(z) ->> ''serie'') = $1)', t) into enc using x.k;
      if not enc then problema := 'registro_borrado'; tabla := t; registro := x.k; detalle := 'El registro existe en la bitácora pero no en la tabla.'; return next; end if;
    end loop;
  end loop;
end $$;

-- Los datos iniciales (configuración, fondos y categorías base) también quedan en la bitácora
do $$
declare t text; x record;
begin
  perform set_config('TimeZone', 'UTC', true);
  foreach t in array array['config','fondos','categorias'] loop
    for x in execute format('select (to_jsonb(z) ->> ''id'') as k, to_jsonb(z) as j from public.%I z where not exists
                             (select 1 from public.bitacora b where b.tabla = %L and b.registro = (to_jsonb(z) ->> ''id'')) order by 1', t, t) loop
      perform public._encadenar('INSERT', t, x.k, x.j, false);
    end loop;
  end loop;
end $$;

-- ---------- balance anual (estatuto: art. 26 f y art. 30) ----------
-- El tesorero presenta en enero el balance general del año a la Comisión Revisora de Cuentas, y la comisión informa a la asamblea.
-- Usa la misma regla de los cierres mensuales (_resumen): todo saldo es una suma de movimientos vigentes o por aprobar.
create or replace function public.balance_anual(p_anio int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d1 date; d2 date; r jsonb;
begin
  perform _exigir(ve_tesoreria(), 'Sin acceso.');
  perform _exigir(p_anio between 2000 and 2100, 'Año no válido.');
  d1 := make_date(p_anio, 1, 1); d2 := make_date(p_anio + 1, 1, 1);
  with a as (select x.*, coalesce(c.nombre, case x.tipo when 'traspaso' then case when x.importe > 0 then 'Traspasos recibidos' else 'Traspasos enviados' end else 'Ajustes' end) as concepto
               from v_asientos x left join categorias c on c.id = x.categoria_id)
  select jsonb_build_object(
    'anio', p_anio, 'iglesia', (select iglesia from config), 'rut', (select rut from config), 'generado_at', now(),
    'desde', greatest(d1, coalesce((select min(fecha) from a), d1)), 'hasta', least(d2 - 1, _hoy()),
    'fondos', (select coalesce(jsonb_agg(jsonb_build_object(
        'fondo', f.nombre,
        'inicial', (select coalesce(sum(importe), 0) from a where a.fondo_id = f.id and a.fecha < d1),
        'entradas', (select coalesce(sum(importe), 0) from a where a.fondo_id = f.id and a.fecha >= d1 and a.fecha < d2 and importe > 0),
        'salidas', (select coalesce(-sum(importe), 0) from a where a.fondo_id = f.id and a.fecha >= d1 and a.fecha < d2 and importe < 0),
        'final', (select coalesce(sum(importe), 0) from a where a.fondo_id = f.id and a.fecha < d2),
        'conceptos', (select coalesce(jsonb_agg(jsonb_build_object('concepto', concepto, 'total', total, 'registros', n) order by total desc), '[]') from
           (select concepto, sum(importe) as total, count(*) as n from a where a.fondo_id = f.id and a.fecha >= d1 and a.fecha < d2 group by concepto) q),
        'meses', (select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'entradas', e, 'salidas', sal) order by mes), '[]') from
           (select to_char(a.fecha, 'YYYY-MM') as mes, coalesce(sum(importe) filter (where importe > 0), 0) as e, coalesce(-sum(importe) filter (where importe < 0), 0) as sal
              from a where a.fondo_id = f.id and a.fecha >= d1 and a.fecha < d2 group by 1) q)
      ) order by f.id), '[]') from fondos f where f.activo or exists (select 1 from a where a.fondo_id = f.id and a.fecha < d2)),
    'custodias', (select coalesce(jsonb_agg(jsonb_build_object('custodia', cu.nombre, 'tipo', cu.tipo,
        'final', (select coalesce(sum(importe), 0) from a where a.custodia_id = cu.id and a.fecha < d2)) order by cu.id), '[]') from custodias cu),
    'obligaciones', (select coalesce(jsonb_agg(jsonb_build_object('nombre', o.nombre, 'tipo', o.tipo, 'monto', o.monto, 'saldo', _saldo_obligacion(o.id),
        'acuerdo', (select concat_ws(' · ', a.numero, to_char(a.fecha, 'DD-MM-YYYY')) from acuerdos a where a.id = o.acuerdo_id),
        'pagado_en_el_anio', (select coalesce(sum(m.monto), 0) from movimientos m where m.obligacion_id = o.id and m.estado in ('vigente','por_aprobar') and m.fecha >= d1 and m.fecha < d2)) order by o.created_at), '[]')
        from obligaciones o where o.activa),
    -- Art. 26 e): el inventario al cierre del año, con las altas y las bajas del año
    'inventario', (with b as (select x.*, coalesce(x.fecha_adquisicion, (x.created_at at time zone 'America/Santiago')::date) as llegada from bienes x)
      select jsonb_build_object(
        'bienes', count(*) filter (where llegada < d2 and (baja_fecha is null or baja_fecha >= d2)),
        'valor', coalesce(sum(valor) filter (where llegada < d2 and (baja_fecha is null or baja_fecha >= d2)), 0),
        'sin_valor', count(*) filter (where valor is null and llegada < d2 and (baja_fecha is null or baja_fecha >= d2)),
        'altas', count(*) filter (where llegada >= d1 and llegada < d2),
        'bajas', coalesce(jsonb_agg(jsonb_build_object('folio', folio, 'nombre', nombre, 'fecha', baja_fecha, 'motivo', baja_motivo, 'valor', valor) order by baja_fecha, folio)
                   filter (where baja_fecha >= d1 and baja_fecha < d2), '[]'))
      from b),
    'control', jsonb_build_object(
        'meses_cerrados', (select count(*) from cierres where periodo like p_anio || '-%' and estado = 'cerrado'),
        'movimientos', (select count(*) from movimientos m where m.fecha >= d1 and m.fecha < d2 and m.estado in ('vigente','por_aprobar')),
        'sin_comprobante', (select count(*) from movimientos m where m.fecha >= d1 and m.fecha < d2 and m.estado in ('vigente','por_aprobar') and m.tipo in ('ingreso','egreso') and not _tiene_respaldo(m)),
        'por_aprobar', (select count(*) from movimientos m where m.fecha >= d1 and m.fecha < d2 and m.estado = 'por_aprobar'),
        'anulados', (select count(*) from movimientos m where m.fecha >= d1 and m.fecha < d2 and m.estado = 'anulado'),
        'observaciones_abiertas', (select count(*) from observaciones where estado <> 'aclarada'))
  ) into r;
  return r;
end $$;

-- ---------- versión del esquema ----------
-- La app compara este número con el que necesita (ESQUEMA_MINIMO en web/app.js) y avisa al administrador si la base quedó atrás.
-- Súbelo cada vez que un cambio de este archivo sea necesario para la app publicada.
create or replace function public.version_esquema() returns int
language sql immutable set search_path = public as $$ select 20261227 $$;

-- ---------- permisos de ejecución ----------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public._bitacora(), public._inmutable(), public._proteger(), public._proteger_cierre(), public._control_periodo(),
  public._encadenar(text, text, text, jsonb, boolean), public._folio(text), public._resumen(text), public._sello(text),
  public._fila_historia(jsonb, int) from authenticated;
-- Funciones internas que solo llaman otras funciones: dejan de estar disponibles como llamadas directas desde la app.
-- Quedan disponibles _conteo_oculto y _tiene_respaldo porque una política y una vista las evalúan con los permisos de quien consulta.
revoke execute on function public._actor(text[], boolean), public._exigir(boolean, text), public._exigir_periodo(date), public._hoy(),
  public._familia(uuid, uuid), public._vinculado(uuid), public._mes_cerrado(date), public._saldo_obligacion(uuid),
  public._avance_meta(public.metas, boolean, boolean), public._acuerdo_asamblea(uuid), public._msg_acuerdo_asamblea(), public._gira_cuenta_iglesia(text, int, int, uuid) from authenticated;
grant execute on function public.resumen_publico(), public.verificar_recibo(text), public.confirmar_entrega_enlace(text), public.metas_publicas() to anon;

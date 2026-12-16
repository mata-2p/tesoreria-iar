-- Una tesorería recién instalada, tal como queda el primer día: entra quien la instaló (administra y revisa) y todavía no hay nada registrado.
-- Sirve para probar la primera experiencia de uso sobre pantallas vacías. El nombre y el correo son ficticios.
\set ON_ERROR_STOP 1
set time zone 'America/Santiago';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"12121212-1212-1212-1212-121212121212","email":"recien@ejemplo.cl"}', false);
select inicializar('Administradora Ejemplo') is not null as inicializada;

-- Quienes tienen usuario ya aceptaron el aviso de datos vigente (web/guia.js, AVISO_DATOS.version): así las pruebas entran directo.
-- La pantalla del aviso se prueba aparte (tests/navegador/consentimiento.mjs), con una persona que aún no responde.
reset role;
insert into consentimientos (persona_id, version, texto_sha256, decision)
select p.id, '2026-12.1', repeat('0', 64), 'acepta' from personas p
 where p.user_id is not null and p.tipo = 'persona' and not p.anonimizado
   and not coalesce((select c.decision = 'acepta' and c.version = '2026-12.1' from consentimientos c where c.persona_id = p.id order by c.created_at desc, c.id desc limit 1), false);

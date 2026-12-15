-- Una tesorería recién instalada, tal como queda el primer día: entra quien la instaló (administra y revisa) y todavía no hay nada registrado.
-- Sirve para probar la primera experiencia de uso sobre pantallas vacías. El nombre y el correo son ficticios.
\set ON_ERROR_STOP 1
set time zone 'America/Santiago';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"12121212-1212-1212-1212-121212121212","email":"recien@ejemplo.cl"}', false);
select inicializar('Administradora Ejemplo') is not null as inicializada;

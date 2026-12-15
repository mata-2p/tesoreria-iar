// El respaldo diario revisa la forma de los secretos de adjuntos y dice qué está mal sin mostrarlos.
import test from 'node:test'; import assert from 'node:assert/strict';
import { revisarSecretos } from '../scripts/secretos-supabase.mjs';
const jwt = (rol) => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ role: rol })).toString('base64url') + '.firma';
const URL_OK = 'https://abcdefghij.supabase.co', CLAVE_OK = 'sb_secret_' + 'x'.repeat(30);

test('secretos bien puestos: sin problemas', () => {
  assert.deepEqual(revisarSecretos(URL_OK, CLAVE_OK), []);
  assert.deepEqual(revisarSecretos(URL_OK + '/', CLAVE_OK), []);
  assert.deepEqual(revisarSecretos(URL_OK, jwt('service_role')), []);
});
test('URL del panel, con /rest/v1, sin https o de otro dominio', () => {
  assert.match(revisarSecretos('https://supabase.com/dashboard/project/abcdefghij', CLAVE_OK).join(), /enlace del panel/);
  assert.match(revisarSecretos(URL_OK + '/rest/v1', CLAVE_OK).join(), /después de \.supabase\.co/);
  assert.match(revisarSecretos('http://abcdefghij.supabase.co', CLAVE_OK).join(), /https/);
  assert.match(revisarSecretos('abcdefghij.supabase.co', CLAVE_OK).join(), /no es una dirección web/);
  assert.match(revisarSecretos('https://ejemplo.cl', CLAVE_OK).join(), /no termina en \.supabase\.co/);
});
test('clave pública o anon en vez de la secreta', () => {
  assert.match(revisarSecretos(URL_OK, 'sb_publishable_abc').join(), /clave pública/);
  assert.match(revisarSecretos(URL_OK, jwt('anon')).join(), /«anon»/);
  assert.match(revisarSecretos(URL_OK, 'cualquier-cosa').join(), /no parece una clave/);
});
test('los mensajes nunca repiten la dirección ni la clave', () => {
  const url = 'https://supabase.com/dashboard/project/proyecto-secreto-123', clave = 'sb_publishable_CLAVE_SECRETA';
  const txt = revisarSecretos(url, clave).join(' ');
  assert.ok(!txt.includes('proyecto-secreto-123') && !txt.includes('CLAVE_SECRETA'), txt);
});
test('el enlace del panel da un solo motivo, el correcto', () => {
  assert.equal(revisarSecretos('https://supabase.com/dashboard/project/abc', CLAVE_OK).length, 1);
});

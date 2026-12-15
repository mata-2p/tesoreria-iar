// Revisa la forma de SUPABASE_URL y SUPABASE_SERVICE_KEY sin mostrarlos (los registros de Actions son públicos).
// Devuelve la lista de problemas (vacía si se ven bien).
export function revisarSecretos(url, key) {
  const p = [];
  let u = null;
  try { u = new URL(url); } catch { p.push('SUPABASE_URL no es una dirección web. Debe ser como https://xxxx.supabase.co'); }
  if (u) {
    if (u.protocol !== 'https:') p.push('SUPABASE_URL debe empezar con https://');
    if (/(^|\.)supabase\.com$/.test(u.hostname)) p.push('SUPABASE_URL es el enlace del panel de Supabase; debe ser la «Project URL» (https://xxxx.supabase.co), en Project Settings → Data API');
    else if (!u.hostname.endsWith('.supabase.co')) p.push('SUPABASE_URL no termina en .supabase.co');
    if (u.hostname.endsWith('.supabase.co') && u.pathname.replace(/\/+$/, '') !== '') p.push('SUPABASE_URL tiene algo después de .supabase.co (por ejemplo /rest/v1); debe terminar justo ahí');
  }
  if (key.startsWith('sb_publishable_')) p.push('SUPABASE_SERVICE_KEY es la clave pública (sb_publishable_…); debe ser la secreta (sb_secret_…)');
  else if (key.startsWith('eyJ')) {
    let rol = '';
    try { rol = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role || ''; } catch { /* no es un JWT legible */ }
    if (rol && rol !== 'service_role') p.push(`SUPABASE_SERVICE_KEY es la clave «${rol}»; debe ser la «service_role» o una secreta (sb_secret_…)`);
  } else if (!key.startsWith('sb_secret_')) p.push('SUPABASE_SERVICE_KEY no parece una clave de Supabase (sb_secret_… o service_role)');
  return p;
}


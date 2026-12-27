// Cliente de Supabase simulado para ver la app sin servidor: lee de window.__FX (fixture exportado de la base local de pruebas).
(function () {
  const FX = window.__FX || { tables: {}, rpcs: {} };
  const LLAMADAS = (window.__LLAMADAS = []);
  const CONSULTAS = (window.__CONSULTAS = []);   // cada tabla que se lee, en orden: sirve para comprobar que la app no pregunta de más
  const ok = data => ({ data, error: null });
  function consulta(tabla) {
    const st = { filtros: [], orden: null, rango: null, limite: null, uno: false, contar: false };
    // Dos valores se comparan como instantes si ambos lo son (la base guarda «+00:00» y la app pregunta con «Z»); si no, como vengan.
    const esInstante = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v);
    const cmp = (a, b) => { if (esInstante(a) && esInstante(b)) { a = Date.parse(a); b = Date.parse(b); } return a > b ? 1 : a < b ? -1 : 0; };
    const ejecutar = () => {
      CONSULTAS.push(tabla);
      if (window.__TABLA_ERROR && window.__TABLA_ERROR[tabla]) return { data: null, error: window.__TABLA_ERROR[tabla], count: null };   // el servidor no responde bien para esa tabla
      if (tabla === 'config') return ok(FX.tables.config || null);
      let filas = (FX.tables[tabla] || []).slice();
      for (const f of st.filtros) filas = filas.filter(f);
      if (st.orden) { const [c, asc] = st.orden; filas.sort((a, b) => cmp(a[c], b[c]) * (asc ? 1 : -1)); }
      const total = filas.length;
      if (st.rango) filas = filas.slice(st.rango[0], st.rango[1] + 1);
      if (st.limite != null) filas = filas.slice(0, st.limite);
      // Como el servidor: con la cuenta pedida, una página que parte después del final es un error, no una lista vacía.
      if (st.contar && st.rango && st.rango[0] > 0 && st.rango[0] >= total) return { data: null, error: { code: 'PGRST103', message: 'Requested range not satisfiable' }, count: null };
      const r = ok(st.uno ? (filas[0] || null) : filas); if (st.contar) r.count = total; return r;
    };
    const b = {
      select(_cols, o) { if (o && o.count) st.contar = true; return b; }, order(c, o) { st.orden = [c, !o || o.ascending !== false]; return b; }, range(a, z) { st.rango = [a, z]; return b; }, limit(n) { st.limite = n; return b; },
      eq(c, v) { st.filtros.push(r => String(r[c]) === String(v)); return b; }, in(c, vs) { st.filtros.push(r => vs.includes(r[c])); return b; },
      gte(c, v) { st.filtros.push(r => cmp(r[c], v) >= 0); return b; }, lte(c, v) { st.filtros.push(r => cmp(r[c], v) <= 0); return b; },
      gt(c, v) { st.filtros.push(r => cmp(r[c], v) > 0); return b; }, lt(c, v) { st.filtros.push(r => cmp(r[c], v) < 0); return b; },
      maybeSingle() { st.uno = true; return b; }, single() { st.uno = true; return b; },
      then(res, rej) { return Promise.resolve(ejecutar()).then(res, rej); }
    };
    return b;
  }
  const sesionDe = () => FX.uid ? { user: { id: FX.uid, email: FX.email }, access_token: 'x' } : null;
  let sesion = window.__SIN_SESION ? null : sesionDe();
  const cliente = {
    from: consulta,
    async rpc(fn, args) {
      LLAMADAS.push({ fn, args });
      if (window.__RPC_ESPERA) await new Promise(r => setTimeout(r, window.__RPC_ESPERA));   // una red lenta, para ver qué muestra la app mientras espera
      if (window.__RPC_ERROR && window.__RPC_ERROR[fn]) return { data: null, error: window.__RPC_ERROR[fn] };
      if (fn === 'version_esquema') return ok(20261227);
      const r = FX.rpcs[fn];
      if (!r) return ok(null);
      // Lo exportado para esos mismos argumentos (pendientes('2026-11') no es pendientes('2026-12')); si no hay, lo primero.
      const dichos = Object.values(args || {}).filter(x => x != null && typeof x !== 'object').map(String);
      const clave = Object.keys(r).find(k => dichos.length && dichos.every(d => k.includes(`'${d}'`) || k.includes(`(${d})`) || k.includes(`(${d},`) || k.includes(`, ${d})`)));
      const v = Object.values(r); return ok(clave ? r[clave] : v.length ? v[0] : null);
    },
    auth: {
      onAuthStateChange(cb) { window.__AUTH = ev => cb(ev, sesion); setTimeout(() => cb(sesion ? 'SIGNED_IN' : 'INITIAL_SESSION', sesion), 0); return { data: { subscription: { unsubscribe() { } } } }; },
      async signInWithPassword() { window.__LOGINS = (window.__LOGINS || 0) + 1; if (window.__RPC_ESPERA) await new Promise(r => setTimeout(r, window.__RPC_ESPERA)); return { data: {}, error: window.__LOGIN_ERROR || { message: 'Invalid login credentials' } }; },
      async signOut() { return { error: null }; }, async updateUser(d) { (window.__CLAVES = window.__CLAVES || []).push(Object.keys(d)); return ok({}); }, async resetPasswordForEmail(e) { (window.__RESETS = window.__RESETS || []).push(e); return ok({}); },
      // El enlace del correo: abre la sesión y avisa, como el cliente de verdad. window.__ENLACE_ERROR simula uno vencido.
      async verifyOtp(d) { (window.__ENLACES = window.__ENLACES || []).push(d); if (window.__ENLACE_ERROR) return { data: null, error: window.__ENLACE_ERROR };
        sesion = sesionDe(); if (window.__AUTH) window.__AUTH(d.type === 'recovery' ? 'PASSWORD_RECOVERY' : 'SIGNED_IN'); return ok({ session: sesion }); },
      mfa: { async getAuthenticatorAssuranceLevel() { return ok(window.__AAL || { currentLevel: 'aal1', nextLevel: 'aal1' }); }, async listFactors() { return ok({ totp: window.__AAL ? [{ id: 'f1', status: 'verified' }] : [], all: [] }); },
        async enroll() { return ok({ id: 'f1', totp: { qr_code: '', secret: 'ABCDEFGH', uri: '' } }); }, async challengeAndVerify() { if (window.__AAL) window.__AAL = { currentLevel: 'aal2', nextLevel: 'aal2' }; return ok({}); } }
    },
    functions: { async invoke(fn, o) { LLAMADAS.push({ fn: 'funcion:' + fn, args: o && o.body }); if (window.__FUNCION_ERROR) return { data: null, error: window.__FUNCION_ERROR() }; return ok({ ok: true, tipo: 'invitacion' }); } },
    storage: { from() { return { async upload() { return ok({}); }, async createSignedUrl() { return ok({ signedUrl: '' }); }, async createSignedUrls(ps) { return ok((ps || []).map(p => ({ path: p, signedUrl: '' }))); } }; } }
  };
  window.supabase = { createClient: () => cliente };
})();

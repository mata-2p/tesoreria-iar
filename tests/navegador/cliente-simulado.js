// Cliente de Supabase simulado para ver la app sin servidor: lee de window.__FX (fixture exportado de la base local de pruebas).
(function () {
  const FX = window.__FX || { tables: {}, rpcs: {} };
  const LLAMADAS = (window.__LLAMADAS = []);
  const ok = data => ({ data, error: null });
  function consulta(tabla) {
    const st = { filtros: [], orden: null, rango: null, limite: null, uno: false };
    const ejecutar = () => {
      if (tabla === 'config') return ok(FX.tables.config || null);
      let filas = (FX.tables[tabla] || []).slice();
      for (const f of st.filtros) filas = filas.filter(f);
      if (st.orden) { const [c, asc] = st.orden; filas.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1)); }
      if (st.rango) filas = filas.slice(st.rango[0], st.rango[1] + 1);
      if (st.limite != null) filas = filas.slice(0, st.limite);
      return ok(st.uno ? (filas[0] || null) : filas);
    };
    const b = {
      select() { return b; }, order(c, o) { st.orden = [c, !o || o.ascending !== false]; return b; }, range(a, z) { st.rango = [a, z]; return b; }, limit(n) { st.limite = n; return b; },
      eq(c, v) { st.filtros.push(r => r[c] === v); return b; }, in(c, vs) { st.filtros.push(r => vs.includes(r[c])); return b; },
      gte(c, v) { st.filtros.push(r => r[c] >= v); return b; }, lte(c, v) { st.filtros.push(r => r[c] <= v); return b; },
      maybeSingle() { st.uno = true; return b; }, single() { st.uno = true; return b; },
      then(res, rej) { return Promise.resolve(ejecutar()).then(res, rej); }
    };
    return b;
  }
  const sesion = FX.uid ? { user: { id: FX.uid, email: FX.email }, access_token: 'x' } : null;
  const cliente = {
    from: consulta,
    async rpc(fn, args) {
      LLAMADAS.push({ fn, args });
      if (window.__RPC_ESPERA) await new Promise(r => setTimeout(r, window.__RPC_ESPERA));   // una red lenta, para ver qué muestra la app mientras espera
      if (window.__RPC_ERROR && window.__RPC_ERROR[fn]) return { data: null, error: window.__RPC_ERROR[fn] };
      if (fn === 'version_esquema') return ok(20261215);
      const r = FX.rpcs[fn];
      if (!r) return ok(null);
      const v = Object.values(r); return ok(v.length ? v[0] : null);
    },
    auth: {
      onAuthStateChange(cb) { setTimeout(() => cb(sesion ? 'SIGNED_IN' : 'INITIAL_SESSION', sesion), 0); return { data: { subscription: { unsubscribe() { } } } }; },
      async signInWithPassword() { return { data: {}, error: window.__LOGIN_ERROR || { message: 'Invalid login credentials' } }; },
      async signOut() { return { error: null }; }, async updateUser() { return ok({}); }, async resetPasswordForEmail() { return ok({}); },
      mfa: { async getAuthenticatorAssuranceLevel() { return ok({ currentLevel: 'aal1', nextLevel: 'aal1' }); }, async listFactors() { return ok({ totp: [], all: [] }); },
        async enroll() { return ok({ id: 'f1', totp: { qr_code: '', secret: 'ABCDEFGH', uri: '' } }); }, async challengeAndVerify() { return ok({}); } }
    },
    storage: { from() { return { async upload() { return ok({}); }, async createSignedUrl() { return ok({ signedUrl: '' }); }, async createSignedUrls(ps) { return ok((ps || []).map(p => ({ path: p, signedUrl: '' }))); } }; } }
  };
  window.supabase = { createClient: () => cliente };
})();

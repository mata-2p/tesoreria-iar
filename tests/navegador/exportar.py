#!/usr/bin/env python3
# Exporta, para cada rol de prueba, lo que la base entrega a esa persona (con RLS aplicado) como fixture JSON.
# Los datos son los ficticios que dejan las pruebas de aceptación (tests/aceptacion.sql). Uso: exportar.py <base> [nombre=id de usuario ...]
# Sin pares «nombre=id» exporta los siete roles de las pruebas de aceptación; con ellos, solo esos usuarios (por ejemplo, el de una base recién instalada).
#
# Si una consulta falla, la exportación se detiene: un dato que falta en silencio deja una pantalla sin probar.
# Lo único que se acepta es que la base le niegue una función a un rol («Sin acceso», «Esta acción corresponde a…»): ese rol queda sin ese dato, como en la app.
import json, subprocess, sys, os
BD = sys.argv[1] if len(sys.argv) > 1 else 'prueba_tesoreria'
SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
os.makedirs(SALIDA, exist_ok=True)
ROLES = {'tesorero': '11111111-1111-1111-1111-111111111111', 'aprobador': '22222222-2222-2222-2222-222222222222', 'revisor': '77777777-7777-7777-7777-777777777777',
         'contador': '55555555-5555-5555-5555-555555555555', 'receptor': '66666666-6666-6666-6666-666666666666', 'secretario': '99999999-9999-9999-9999-999999999999',
         'aportante': '88888888-8888-8888-8888-888888888888'}
if any('=' in a for a in sys.argv[2:]): ROLES = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a)
TABLAS = ['personas', 'consentimientos', 'fondos', 'custodias', 'categorias', 'acuerdos', 'v_movimientos', 'conteos', 'recibos', 'compromisos', 'obligaciones', 'v_cuotas', 'bienes', 'anulaciones', 'arqueos',
          'cierres', 'observaciones', 'observacion_respuestas', 'adjuntos', 'cartola_lineas']
NEGADO = ('function _actor(', 'function _exigir(', 'permission denied')   # quien se niega es la propia regla de la base (_actor o _exigir): no es un error de la exportación

def psql(sql, tolerar=False):
    r = subprocess.run(['psql', '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-d', BD], input=sql, capture_output=True, text=True)
    if r.returncode:
        if tolerar and any(n in r.stderr for n in NEGADO): return None
        sys.exit(f'exportar.py: la consulta falló en {BD}\n{sql.strip()[-400:]}\n{r.stderr.strip()}')
    return r.stdout

lit = lambda t: "'" + t.replace("'", "''") + "'"   # un texto como literal de SQL: pendientes('2026-11') lleva comillas dentro
# Los meses y el año que la app pregunta salen del reloj de la base (hora de Chile) y de los cierres que existen: nada queda fijo a una fecha.
ahora = "(now() at time zone 'America/Santiago')"
MES, ANTERIOR, ANIO = psql(f"select to_char({ahora}, 'YYYY-MM'), to_char({ahora} - interval '1 month', 'YYYY-MM'), to_char({ahora}, 'YYYY');").strip().split('|')
CIERRES = [p for p in psql('select periodo from cierres order by periodo;').split() if p]
PERIODOS = sorted({MES, ANTERIOR, *CIERRES})
SETOF = ['conteos_por_confirmar()', 'arqueos_por_confirmar()', 'equipo()', 'verificar_integridad()'] + [f"pendientes('{p}')" for p in (ANTERIOR, MES, *[c for c in CIERRES if c not in (ANTERIOR, MES)])]
ESCALAR = ['estado_cuenta(null)', 'mis_entregas()', 'resumen_publico()', f'balance_anual({ANIO})', 'avance_metas()', 'metas_publicas()'] + [f"verificar_sello('{p}')" for p in ([ANTERIOR] if ANTERIOR in CIERRES else []) + [c for c in CIERRES if c != ANTERIOR]]

for rol, uid in ROLES.items():
    pre = f"set role authenticated; select set_config('request.jwt.claims', '{{\"sub\":\"{uid}\",\"email\":\"{rol}@ejemplo.cl\"}}', false);\n"
    sql = pre + "select 'config§' || coalesce((select to_jsonb(c)::text from config c), 'null');\n"
    for t in TABLAS: sql += f"select '{t}§' || coalesce((select jsonb_agg(to_jsonb(x))::text from (select * from {t}) x), '[]');\n"
    sql += "select 'bitacora§' || coalesce((select jsonb_agg(to_jsonb(x))::text from (select * from bitacora order by id desc limit 300) x), '[]');\n"
    salida = psql(sql)
    negadas = []
    for f in SETOF + ESCALAR:
        etiqueta = lit(f"rpc:{f.split('(')[0]}:{f}§")
        cuerpo = f"coalesce((select jsonb_agg(to_jsonb(x))::text from {f} x), '[]')" if f in SETOF else f"coalesce(({f.replace('null', 'null::uuid')})::text, 'null')"
        r = psql(pre + f"select {etiqueta} || {cuerpo};\n", tolerar=True)
        if r is None: negadas.append(f.split('(')[0])
        else: salida += r
    fx = {'uid': uid, 'email': f'{rol}@ejemplo.cl', 'tables': {}, 'rpcs': {}}
    for line in salida.splitlines():
        if '§' not in line: continue
        k, v = line.split('§', 1)
        try: val = json.loads(v)
        except Exception: sys.exit(f'exportar.py: «{k}» no vino como JSON para {rol}')
        if k.startswith('rpc:'):
            _, fn, call = k.split(':', 2); fx['rpcs'].setdefault(fn, {})[call] = val
        else: fx['tables'][k] = val
    json.dump(fx, open(os.path.join(SALIDA, f'{rol}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(rol, {k: (len(v) if isinstance(v, list) else 1) for k, v in fx['tables'].items() if v}, 'rpcs', {k: len(v) for k, v in fx['rpcs'].items()}, ('· la base no le entrega: ' + ', '.join(sorted(set(negadas)))) if negadas else '')

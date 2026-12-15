#!/usr/bin/env python3
# Exporta, para cada rol de prueba, lo que la base entrega a esa persona (con RLS aplicado) como fixture JSON.
# Los datos son los ficticios que dejan las pruebas de aceptación (tests/aceptacion.sql). Uso: exportar.py <base> [nombre=id de usuario ...]
# Sin pares «nombre=id» exporta los siete roles de las pruebas de aceptación; con ellos, solo esos usuarios (por ejemplo, el de una base recién instalada).
import json, subprocess, sys, os
BD = sys.argv[1] if len(sys.argv) > 1 else 'prueba_tesoreria'
SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
os.makedirs(SALIDA, exist_ok=True)
ROLES = {'tesorero': '11111111-1111-1111-1111-111111111111', 'aprobador': '22222222-2222-2222-2222-222222222222', 'revisor': '77777777-7777-7777-7777-777777777777',
         'contador': '55555555-5555-5555-5555-555555555555', 'receptor': '66666666-6666-6666-6666-666666666666', 'secretario': '99999999-9999-9999-9999-999999999999',
         'aportante': '88888888-8888-8888-8888-888888888888'}
if any('=' in a for a in sys.argv[2:]): ROLES = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a)
TABLAS = ['personas', 'fondos', 'custodias', 'categorias', 'acuerdos', 'v_movimientos', 'conteos', 'recibos', 'compromisos', 'obligaciones', 'v_cuotas', 'anulaciones', 'arqueos',
          'cierres', 'observaciones', 'observacion_respuestas', 'adjuntos', 'cartola_lineas']
SETOF = ['conteos_por_confirmar()', 'arqueos_por_confirmar()', 'equipo()', "pendientes('2026-11')", "pendientes('2026-12')", 'verificar_integridad()']
ESCALAR = ['estado_cuenta(null)', 'mis_entregas()', 'resumen_publico()', "verificar_sello('2026-11')", 'balance_anual(2026)', 'avance_metas()', 'metas_publicas()']
def psql(sql):
    r = subprocess.run(['psql', '-X', '-At', '-d', BD], input=sql, capture_output=True, text=True)
    return r.stdout
for rol, uid in ROLES.items():
    pre = f"set role authenticated; select set_config('request.jwt.claims', '{{\"sub\":\"{uid}\",\"email\":\"{rol}@ejemplo.cl\"}}', false);\n"
    sql = pre + "select 'config§' || coalesce((select to_jsonb(c)::text from config c), 'null');\n"
    for t in TABLAS: sql += f"select '{t}§' || coalesce((select jsonb_agg(to_jsonb(x))::text from (select * from {t}) x), '[]');\n"
    sql += "select 'bitacora§' || coalesce((select jsonb_agg(to_jsonb(x))::text from (select * from bitacora order by id desc limit 300) x), '[]');\n"
    for f in SETOF: sql += f"select 'rpc:{f.split('(')[0]}:{f}§' || coalesce((select jsonb_agg(to_jsonb(x))::text from {f} x), '[]');\n"
    for f in ESCALAR: sql += f"select 'rpc:{f.split('(')[0]}:{f}§' || coalesce(({f.replace('null', 'null::uuid')})::text, 'null');\n"
    fx = {'uid': uid, 'email': f'{rol}@ejemplo.cl', 'tables': {}, 'rpcs': {}}
    for line in psql(sql).splitlines():
        if '§' not in line: continue
        k, v = line.split('§', 1)
        try: val = json.loads(v)
        except Exception: continue
        if k.startswith('rpc:'):
            _, fn, call = k.split(':', 2); fx['rpcs'].setdefault(fn, {})[call] = val
        else: fx['tables'][k] = val
    json.dump(fx, open(os.path.join(SALIDA, f'{rol}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(rol, {k: (len(v) if isinstance(v, list) else 1) for k, v in fx['tables'].items() if v}, 'rpcs', list(fx['rpcs']))

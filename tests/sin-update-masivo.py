# Supabase activa pg_safeupdate para las llamadas desde la app:
# todo UPDATE o DELETE debe tener WHERE. Esta revisión falla si alguno no lo tiene.
import re, sys
s = open(sys.argv[1]).read()
malos = []
for m in re.finditer(r'\b(update\s+(?:public\.)?\w+\s+set\b|delete\s+from\b)', s, re.I):
    stmt = s[m.start():s.find(';', m.start())]
    if not re.search(r'\bwhere\b', stmt, re.I):
        malos.append(f"línea {s.count(chr(10), 0, m.start()) + 1}: {stmt[:70]!r}")
if malos:
    print("FAIL UPDATE/DELETE sin WHERE (Supabase los rechaza):", *malos, sep="\n  "); sys.exit(1)
print("ok   todo UPDATE/DELETE tiene WHERE")

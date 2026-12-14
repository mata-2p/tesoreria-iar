# Portal de la iglesia: cómo encaja la tesorería

Propuesta de arquitectura (diciembre de 2026). El portal aún no existe; este documento deja decidido cómo se construiría para que la tesorería sea una de sus partes y no un sitio aparte.

## Qué se quiere

Un sitio principal de la iglesia con tres zonas:

| Zona | Quién entra | Qué tiene |
|---|---|---|
| **Pública** | Cualquier persona | Quiénes somos, horarios y ubicación, predicaciones o radio, contacto, resumen publicado de la tesorería y verificación de recibos |
| **Miembros** | Personas con usuario | Mis aportes y compromisos, mis recibos, avisos internos |
| **Tesorería** | Quienes tienen un rol de tesorería | La app actual: ofrendas, recibos, libro, cierres, revisión |

## Decisión

**Un solo sitio, en un solo dominio, con una carpeta por zona; un solo proyecto de Supabase con un esquema por módulo.**

```
sitio/
  index.html, …          Zona pública (páginas estáticas)
  miembros/              Zona de miembros
  tesoreria/             La app de hoy (lo que ahora está en web/)
  comun/                 Lo que comparten las tres: marca, fuente, variables de color, validar.js, sesión
```

- **Misma dirección, distinta carpeta.** Con `iglesia.cl/` y `iglesia.cl/tesoreria/` la sesión de Supabase es la misma en todo el sitio: quien entra una vez no vuelve a entrar. Con subdominios (`tesoreria.iglesia.cl`) cada uno guarda su propia sesión y habría que entrar dos veces, por eso se descartan.
- **Una sola lista de personas.** La tabla `personas` ya es el directorio. Se agregan dos roles: `miembro` (entra a su zona) y `editor` (publica contenido). Los roles de tesorería no cambian.
- **Un esquema por módulo en la base.** La tesorería se queda en `public`. El contenido del portal va en un esquema `portal` (páginas, avisos, eventos, predicaciones), con sus propias reglas. Lo público se lee con políticas que solo entregan filas marcadas como publicadas.
- **Contenido administrable sin sistema externo.** Para una iglesia de este tamaño basta una pantalla «Contenido» para quien tenga el rol `editor`, con las imágenes en un depósito público de Storage. Evita mantener un WordPress.
- **Mismas reglas de construcción que la tesorería:** archivos estáticos sin compilar, nada de terceros por defecto, validaciones compartidas, pruebas en cada cambio.

## Qué ya quedó listo en la tesorería

- Identidad común: logo oficial, paleta en variables, fuente propia ([identidad.md](identidad.md)).
- La app no asume que vive en la raíz: todas sus rutas son relativas, así que moverla a `/tesoreria/` no cambia el código.
- `PORTAL_URL` en la configuración muestra «Volver al sitio de la iglesia» en la pantalla de ingreso.
- Las cuatro funciones públicas (`resumen_publico`, `metas_publicas`, `verificar_recibo`, `confirmar_entrega_enlace`) son las únicas que se pueden llamar sin sesión, y una prueba lo comprueba (`tests/endurecimiento.sql`, regla E2). El portal puede mostrar el resumen publicado llamando a la primera y el avance de las metas públicas llamando a la segunda.
- La página `#avance` de la tesorería ya muestra las metas públicas sin usuario. La tesorería no se puede incrustar en un marco de otra página (su política de contenido lo impide): el portal debe pedir los datos con `metas_publicas()` y dibujarlos con su propio diseño.
- Validaciones y mensajes en un módulo aparte (`web/validar.js`) que el portal puede reutilizar en su formulario de contacto.

## Seguridad al abrir una zona pública

Un sitio público recibe más visitas y más intentos que una app interna. Reglas para que eso no toque a la tesorería:

1. **Cabeceras por zona.** `/tesoreria/*` mantiene la política estricta de hoy (solo su propio código y su proyecto de Supabase). Si la zona pública necesita incrustar un video, un mapa o la radio, ese permiso se da solo en sus rutas.
2. **Sin sesión no se lee ninguna tabla de tesorería.** El rol `anon` solo recibe permisos explícitos sobre el esquema `portal` y las cuatro funciones públicas.
3. **Formularios públicos con freno.** Contacto e inscripciones con límite por visitante (Cloudflare) y verificación de que es una persona, validada en el servidor.
4. **Registro de usuarios cerrado.** Las cuentas las sigue creando un administrador. Si algún día se abre el registro para miembros, la vinculación por correo de `vincular_usuario()` debe cambiar a una invitación aprobada, no antes.
5. **Datos personales.** Publicar fotos, nombres o testimonios necesita consentimiento registrado (Ley 19.628 y su reforma, Ley 21.719). Nada de lo que hoy guarda la tesorería sobre personas se publica.

## Etapas

| Etapa | Qué se hace | Depende de |
|---|---|---|
| 0 | Identidad y base común en la tesorería | Hecho |
| 1 | Mover la app a `/tesoreria/` y publicar una portada mínima: nombre, horarios, ubicación, contacto, resumen publicado y verificación de recibos | Dominio y textos de la iglesia |
| 2 | Zona de miembros: «Mis aportes» sale de la app y pasa a `/miembros/`; rol `miembro` | Etapa 1 |
| 3 | Contenido administrable: avisos, eventos, predicaciones o radio; rol `editor` | Quién va a publicar |
| 4 | Dominio propio y correo de la iglesia para invitar personas y recuperar contraseñas | Contratar dominio y servicio de correo |

## Lo que debe decidir el directorio

- El dominio (por ejemplo, uno `.cl` a nombre de la iglesia y no de una persona).
- Quién publica contenido y quién lo revisa.
- Qué parte del resumen de tesorería se muestra al público y cuál solo a miembros.
- La política de fotos y datos de personas.

## Alternativas que se descartaron

- **Portal en un servicio aparte (WordPress, Google Sites) con un enlace a la tesorería.** Es lo más rápido, pero son dos identidades, dos sesiones y dos diseños, y un WordPress exige mantención de seguridad constante.
- **Una sola aplicación grande.** Mezclaría el código público con el de tesorería; un error en una página pública podría afectar a la parte que maneja dinero.
- **Subdominios por zona.** Obligan a entrar dos veces y complican las cabeceras.

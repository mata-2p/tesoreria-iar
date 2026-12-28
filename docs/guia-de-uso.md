# Guía de uso

> Este documento se arma solo desde `web/guia.js`. No lo edites a mano: cambia ese archivo y ejecuta `node scripts/guia-md.mjs`.

La misma guía está dentro de la app, siempre a mano:

- **La primera vez**, la app ofrece mostrarte la pantalla: un recorrido de un minuto que ilumina cada parte y la explica en una frase. Se puede saltar, y se repite desde Ayuda.
- **Inicio** dice qué te toca hacer ahora según tu rol. Si la tesorería recién se instaló, muestra los pasos para dejarla lista.
- El botón **Ayuda**, arriba en todas las pantallas, dice para qué sirve esa pantalla, muestra paso a paso lo que se hace ahí y explica sus palabras.
- La pantalla **Guía** reúne todo: tu rol, los demás roles, cada tarea y el glosario. Al tocar el botón de una tarea, sus pasos quedan a la vista mientras la haces.

No hace falta saber de contabilidad. Cada tarea tiene pocos pasos, dice cuándo se hace y por qué importa.

## Quién hace qué

Cada tarea la hace una persona distinta a propósito: una cuenta, otra registra, otra aprueba y otra revisa. Así nadie queda solo frente al dinero.

| Rol | En una frase |
|---|---|
| [Tesorero](#tesorero) | Llevas el registro del dinero de la iglesia: lo que entra, lo que sale y dónde está. |
| [Contador de ofrenda](#contador-de-ofrenda) | Cuentas la ofrenda de cada reunión junto a otra persona. |
| [Receptor de aportes](#receptor-de-aportes) | Recibes los aportes al fondo del templo y entregas un recibo por cada uno. |
| [Secretario](#secretario) | Dejas constancia de lo que el directorio acuerda y apoyas a tesorería en el registro. |
| [Aprobador (directorio)](#aprobador-directorio) | Apruebas, en nombre del directorio, lo que tesorería no puede decidir sola. |
| [Comisión revisora](#comision-revisora) | Revisas que el registro esté completo y respaldado, sin modificarlo. |
| [Administrador técnico](#administrador-tecnico) | Dejas el sistema listo y das acceso a cada persona. |
| [Aportante](#aportante) | Ves tus propios aportes y recibos. |

## Roles

### Tesorero

Llevas el registro del dinero de la iglesia: lo que entra, lo que sale y dónde está.

- Recibes las ofrendas ya contadas y las dejas en la caja o en el banco.
- Registras cada gasto con su comprobante.
- Pagas las cuotas de las deudas y sigues las metas.
- Comparas el registro con la caja y con el banco.
- Preparas el cierre de cada mes para que el directorio lo apruebe.

**La regla de oro.** Tú registras, otra persona aprueba y otra revisa. No es desconfianza: es lo que te protege si alguien pregunta.

| Cada cuánto | Qué |
|---|---|
| Cada semana | Recibir los conteos, registrar los gastos y adjuntar los comprobantes. |
| Cada mes | Contar la caja, comparar con la cartola del banco y preparar el cierre. |
| Cada año | Presentar el balance anual a la asamblea. |

Tareas, en el orden en que conviene aprenderlas:

1. [Recibir una ofrenda ya contada](#recibir-una-ofrenda-ya-contada)
2. [Registrar un gasto](#registrar-un-gasto)
3. [Pagar una cuota de una deuda](#pagar-una-cuota-de-una-deuda)
4. [Registrar un préstamo o una hipoteca](#registrar-un-prestamo-o-una-hipoteca)
5. [Anotar un bien en el inventario](#anotar-un-bien-en-el-inventario)
6. [Contar la caja (arqueo)](#contar-la-caja-arqueo)
7. [Comparar con el banco](#comparar-con-el-banco)
8. [Cerrar el mes](#cerrar-el-mes)
9. [Corregir un error](#corregir-un-error)
10. [Registrar un acuerdo](#registrar-un-acuerdo)
11. [Mostrar el avance de una meta](#mostrar-el-avance-de-una-meta)
12. [Presentar el balance anual](#presentar-el-balance-anual)
13. [Emitir un recibo por un aporte](#emitir-un-recibo-por-un-aporte)
14. [Agregar a una persona](#agregar-a-una-persona)
15. [Subir los comprobantes de la carga inicial](#subir-los-comprobantes-de-la-carga-inicial)

### Contador de ofrenda

Cuentas la ofrenda de cada reunión junto a otra persona.

- Cuentas el efectivo y anotas las transferencias al terminar la reunión.
- Si otra persona contó primero, cuentas tú también, sin mirar su número, y lo confirmas.
- Dejas anotado el destino de la ofrenda.

**La regla de oro.** Siempre cuentan dos. Así nadie queda solo con el dinero y nadie tiene que dar explicaciones después.

| Cada cuánto | Qué |
|---|---|
| Cada reunión | Contar la ofrenda o confirmar el conteo de la otra persona. También se registra cuando no hubo ofrenda. |

Tareas, en el orden en que conviene aprenderlas:

1. [Contar una ofrenda](#contar-una-ofrenda)
2. [Confirmar el conteo de otra persona](#confirmar-el-conteo-de-otra-persona)
3. [Corregir un error](#corregir-un-error)

### Receptor de aportes

Recibes los aportes al fondo del templo y entregas un recibo por cada uno.

- Emites un recibo cada vez que alguien aporta. El número lo pone el sistema.
- Agregas a la persona si es su primer aporte y marcas su consentimiento.
- Anotas el compromiso de quien quiere aportar todos los meses.

**La regla de oro.** Todo aporte lleva su recibo en el momento. Un aporte sin recibo no existe para la tesorería.

| Cada cuánto | Qué |
|---|---|
| Cada vez que recibes un aporte | Emitir el recibo e indicar dónde queda el dinero. |

Tareas, en el orden en que conviene aprenderlas:

1. [Emitir un recibo por un aporte](#emitir-un-recibo-por-un-aporte)
2. [Agregar a una persona](#agregar-a-una-persona)
3. [Corregir un error](#corregir-un-error)

### Secretario

Dejas constancia de lo que el directorio acuerda y apoyas a tesorería en el registro.

- Registras los acuerdos del directorio o de la asamblea que autorizan gastos.
- Registras movimientos en los fondos que el directorio habilitó para secretaría.
- Confirmas entregas de dinero y firmas arqueos como segunda persona.

**La regla de oro.** Un gasto importante se apoya en un acuerdo escrito. Sin acuerdo, el sistema lo deja a la vista.

| Cada cuánto | Qué |
|---|---|
| Después de cada reunión de directorio | Registrar los acuerdos que tocan dinero. |
| Cuando haga falta | Registrar un gasto o firmar un arqueo. |

Tareas, en el orden en que conviene aprenderlas:

1. [Registrar un acuerdo](#registrar-un-acuerdo)
2. [Registrar un gasto](#registrar-un-gasto)
3. [Contar la caja (arqueo)](#contar-la-caja-arqueo)
4. [Corregir un error](#corregir-un-error)
5. [Agregar a una persona](#agregar-a-una-persona)

### Aprobador (directorio)

Apruebas, en nombre del directorio, lo que tesorería no puede decidir sola.

- Apruebas o rechazas los movimientos que superan el tope fijado.
- Resuelves las solicitudes de anulación.
- Cierras cada mes después de revisar lo que preparó tesorería.

**La regla de oro.** Aprueba solo lo que entiendes y puedes respaldar. Si falta el comprobante o el acuerdo, pídelo antes.

| Cada cuánto | Qué |
|---|---|
| Cuando Inicio te avise | Revisar lo que espera tu aprobación. |
| Cada mes | Cerrar el mes anterior dentro del plazo. |

Tareas, en el orden en que conviene aprenderlas:

1. [Aprobar o rechazar](#aprobar-o-rechazar)
2. [Cerrar el mes](#cerrar-el-mes)
3. [Contar la caja (arqueo)](#contar-la-caja-arqueo)
4. [Presentar el balance anual](#presentar-el-balance-anual)

### Comisión revisora

Revisas que el registro esté completo y respaldado, sin modificarlo.

- Puedes leer todo: movimientos, comprobantes, recibos y la bitácora.
- Dejas una observación cuando algo no calza o falta un respaldo.
- Compruebas que nadie alteró los registros.

**La regla de oro.** Miras, preguntas y dejas constancia. No corriges: eso lo hace tesorería, y queda registrado.

| Cada cuánto | Qué |
|---|---|
| Durante el año | Revisar por muestreo y dejar observaciones. |
| Antes de la asamblea | Revisar el balance anual y que las observaciones estén aclaradas. |

Tareas, en el orden en que conviene aprenderlas:

1. [Revisar la tesorería](#revisar-la-tesoreria)
2. [Presentar el balance anual](#presentar-el-balance-anual)

### Administrador técnico

Dejas el sistema listo y das acceso a cada persona.

- Configuras los datos de la iglesia y las reglas de control.
- Creas los fondos y das a cada persona su rol.
- Revisas la lista de seguridad y que el respaldo funcione.

**La regla de oro.** Administrar el sistema no es manejar el dinero. Por eso este rol no registra movimientos.

| Cada cuánto | Qué |
|---|---|
| Al comenzar | Completar los pasos para dejar lista la tesorería. |
| Cuando cambia el equipo | Dar o quitar roles el mismo día. |
| Cada mes | Mirar la revisión de seguridad en Configuración. |

Tareas, en el orden en que conviene aprenderlas:

1. [Dejar lista la tesorería](#dejar-lista-la-tesoreria)
2. [Agregar a una persona](#agregar-a-una-persona)
3. [Dar acceso y un rol](#dar-acceso-y-un-rol)
4. [Indicar quién es el presidente](#indicar-quien-es-el-presidente)

### Aportante

Ves tus propios aportes y recibos.

- Ves cuánto has aportado y tus compromisos.
- Confirmas cuando tesorería te entrega dinero.

**La regla de oro.** Solo tú y tesorería ven tu información.

Tareas, en el orden en que conviene aprenderlas:

1. [Ver mis aportes](#ver-mis-aportes)

## Paso a paso

### Contar una ofrenda

**Quién:** Contador de ofrenda.  
**Cuándo:** Al terminar cada reunión, también si no hubo ofrenda.

1. Cuenta el efectivo con la otra persona presente.
2. Toca «Contar ofrenda» y elige la fecha y la reunión.
3. Anota el efectivo contado y las transferencias que llegaron.
4. Elige el destino de la ofrenda y guarda.
5. Avísale a la otra persona: tiene que confirmar el conteo con su propio usuario.

**Por qué importa:** Dos conteos que coinciden dejan claro cuánto se recibió, sin depender de la memoria de nadie.

### Confirmar el conteo de otra persona

**Quién:** Contador de ofrenda.  
**Cuándo:** Cuando otra persona ya registró su conteo.

1. Cuenta tú el dinero, sin mirar el número de la otra persona.
2. En Ofrendas, abre el conteo que espera confirmación.
3. Anota lo que te dio a ti y guarda.
4. Si los números no coinciden, vuelvan a contar juntos.

**Por qué importa:** Si el segundo número se copia del primero, el control no sirve.

### Recibir una ofrenda ya contada

**Quién:** Tesorero.  
**Cuándo:** Cuando los dos contadores confirmaron.

1. En Ofrendas, abre el conteo confirmado.
2. Elige la caja donde queda el efectivo y la cuenta que recibió las transferencias.
3. Guarda: el sistema anota los ingresos por ti.

**Por qué importa:** Desde ese momento el dinero queda a tu cargo y aparece en los saldos.

### Emitir un recibo por un aporte

**Quién:** Receptor de aportes, Tesorero.  
**Cuándo:** Cada vez que alguien aporta al fondo del templo.

1. Toca «Emitir recibo» y busca a la persona. Si es su primera vez, agrégala antes.
2. Elige el concepto, el monto y cómo pagó.
3. Indica dónde queda el dinero y guarda.
4. Entrega o envía el recibo. Lleva un código para comprobar que es auténtico.

**Por qué importa:** El recibo protege a quien aporta y a quien recibe.

### Registrar un gasto

**Quién:** Tesorero, Secretario.  
**Cuándo:** El mismo día en que se paga, o lo antes posible.

1. Toca «Registrar movimiento» y elige «Egreso».
2. Elige el fondo y la categoría, y escribe el monto.
3. Describe en pocas palabras qué se pagó y a quién.
4. Indica de qué caja o cuenta salió el dinero y guarda.
5. Abre el movimiento y toca «Adjuntar comprobante». Si no hay boleta, toca «Justificar» y explica por qué.

Si el monto supera el tope fijado por el directorio, el gasto queda esperando a un aprobador.

**Por qué importa:** Un gasto con comprobante se explica solo. Sin comprobante queda como pendiente hasta que se aclare.

### Pagar una cuota de una deuda

**Quién:** Tesorero.  
**Cuándo:** Antes de que venza la cuota. Inicio avisa una semana antes.

1. En Deudas, busca la deuda y mira la próxima cuota.
2. Toca «Registrar pago» y revisa el monto y de dónde sale el dinero.
3. Guarda y adjunta el comprobante del pago.

**Por qué importa:** El avance de la deuda y de su meta se calcula solo desde estos pagos.

### Registrar un préstamo o una hipoteca

**Quién:** Tesorero.  
**Cuándo:** Cuando la iglesia pide dinero prestado o hipoteca un bien.

1. Revisa que el acuerdo de la asamblea esté en Acuerdos. Si no, regístralo primero.
2. En Deudas, toca «Agregar deuda» y anota el monto, el acreedor y desde cuándo.
3. Elige el acuerdo de la asamblea que la autorizó y guarda.
4. Si tiene cuotas, carga su calendario.

**Por qué importa:** El estatuto pide que la asamblea apruebe un préstamo o una hipoteca. Sin su acuerdo, la deuda queda en los pendientes del mes.

### Anotar un bien en el inventario

**Quién:** Tesorero.  
**Cuándo:** Cuando la iglesia compra o recibe algo que dura: equipos, instrumentos, muebles.

1. En Inventario, toca «Agregar bien».
2. Escribe qué es, cuántos hay, dónde está y quién lo tiene.
3. Si se compró con un gasto del libro, elígelo en «Pagado con».
4. Si se vende, se pierde o ya no sirve, ábrelo y toca «Dar de baja», con el motivo.

**Por qué importa:** El estatuto pide al tesorero llevar el inventario de los bienes. Entra al balance anual.

### Contar la caja (arqueo)

**Quién:** Tesorero, Secretario, Aprobador (directorio).  
**Cuándo:** Una vez al mes, y cada vez que cambie quien guarda la caja.

1. Cuenta el dinero de la caja con otra persona presente.
2. En Saldos y arqueo, toca «Registrar arqueo», elige la caja y anota lo contado.
3. El sistema lo compara con lo que debería haber y muestra la diferencia.
4. La otra persona entra con su usuario y toca «Confirmar como segunda persona».

**Por qué importa:** Comprueba que el dinero que dice el sistema es el que hay de verdad.

### Comparar con el banco

**Quién:** Tesorero.  
**Cuándo:** Cada lunes, con las transferencias de la semana. Y al terminar el mes.

1. Descarga los movimientos en Excel. En Mercado Pago están en Reportes, como «Estado de cuenta».
2. En Cartola, toca «Importar cartola» y elige la cuenta y el archivo.
3. En cada abono, revisa quién dice el sistema que es y para qué. Si no estás seguro, pregúntale a la persona.
4. Si es del templo, toca «Emitir recibo». Si es ofrenda, toca «Registrar ofrenda». El monto y la fecha ya vienen puestos.
5. Si aparece «Ya registrado, para unir», elige ese movimiento: así no queda anotado dos veces.

**Por qué importa:** Si el banco y el registro dicen lo mismo, no falta ni sobra nada.

### Cerrar el mes

**Quién:** Tesorero, Aprobador (directorio).  
**Cuándo:** Al terminar cada mes, dentro del plazo que fijó el directorio.

1. Tesorería: en Cierre mensual, toca «Revisar pendientes» y resuelve lo que aparezca.
2. Tesorería: toca «Preparar cierre».
3. Aprobador: revisa el resumen y toca «Cerrar el mes».
4. Si el directorio lo decide, toquen «Publicar resumen a la congregación».

**Por qué importa:** Un mes cerrado ya no cambia. Lo que se informó es lo que quedó.

### Aprobar o rechazar

**Quién:** Aprobador (directorio).  
**Cuándo:** Cuando Inicio muestre «Por aprobar».

1. Abre Por aprobar y revisa cada movimiento: el monto, el comprobante y el acuerdo.
2. Aprueba si está respaldado. Si no, rechaza y escribe qué falta.
3. Las anulaciones se resuelven igual: aprobar o rechazar, con una nota.

Lo que sale de la cuenta de la iglesia lo aprueba el presidente. Si es para él o su familia, lo aprueba otro aprobador.

**Por qué importa:** Así lo importante no depende de una sola persona.

### Corregir un error

**Quién:** Tesorero, Secretario, Receptor de aportes, Contador de ofrenda.  
**Cuándo:** Apenas notes el error.

1. Abre el registro equivocado, toca «Pedir anulación» y escribe el motivo.
2. Un aprobador revisa la solicitud y la resuelve.
3. Registra de nuevo el dato correcto.

**Por qué importa:** Nada se borra: el error y su corrección quedan a la vista. Eso es lo que hace confiable el registro.

### Registrar un acuerdo

**Quién:** Secretario, Tesorero.  
**Cuándo:** Después de la reunión en que se tomó.

1. Toca «Registrar acuerdo».
2. Anota la fecha, quién lo tomó, su número y de qué trata.
3. Al registrar un gasto, elige ese acuerdo como respaldo.

**Por qué importa:** El acuerdo muestra que el gasto lo decidió quien correspondía.

### Mostrar el avance de una meta

**Quién:** Tesorero.  
**Cuándo:** Cuando la iglesia quiere seguir una deuda o una campaña.

1. En Metas, toca «Crear meta» y elige la deuda o el fondo que mide.
2. Decide quién la ve: solo tesorería, los miembros o cualquiera con el enlace.
3. El avance se actualiza solo con cada pago o ingreso aprobado.

**Por qué importa:** Mostrar el avance anima a la congregación y evita preguntas repetidas.

### Presentar el balance anual

**Quién:** Tesorero, Aprobador (directorio), Comisión revisora.  
**Cuándo:** Para la asamblea de cada año.

1. Comprueba que todos los meses del año estén cerrados.
2. En Balance anual, elige el año.
3. Toca «Imprimir o guardar PDF».

**Por qué importa:** Es la cuenta que el estatuto pide rendir a la asamblea.

### Revisar la tesorería

**Quién:** Comisión revisora.  
**Cuándo:** Durante el año y antes de la asamblea.

1. Recorre el Libro y abre algunos movimientos: mira su comprobante.
2. En Revisión, toca «Verificar huellas» para comprobar que nada fue alterado.
3. Si algo no calza, toca «Nueva observación» y descríbelo.
4. Cuando tesorería responda, marca la observación como aclarada.

**Por qué importa:** Una revisión independiente da tranquilidad a la congregación y también al tesorero.

### Agregar a una persona

**Quién:** Administrador técnico, Tesorero, Receptor de aportes, Secretario.  
**Cuándo:** Antes de su primer aporte o de darle un rol.

1. Toca «Agregar persona».
2. Escribe sus nombres y apellidos. El teléfono y el correo son opcionales.
3. Si tendrá usuario, deja el consentimiento sin marcar: lo acepta ella al entrar. Si no, márcalo solo cuando te autorice.

**Por qué importa:** La ley pide el permiso de la persona para guardar sus datos.

### Dar acceso y un rol

**Quién:** Administrador técnico.  
**Cuándo:** Cuando alguien asume una tarea en la tesorería.

1. Agrega a la persona con su correo.
2. En Personas, abre su ficha, toca «Roles y acceso» y marca su rol. Deja marcado el envío del correo y guarda.
3. Le llega una invitación para crear su contraseña. Al entrar, acepta el aviso de datos.
4. Si no le llega, que revise el correo no deseado, o toca «Enviar otra invitación» en su ficha.
5. Cuando deje la tarea, quítale el rol el mismo día.

**Por qué importa:** Cada persona entra con su propio usuario: así queda claro quién hizo qué.

### Dejar lista la tesorería

**Quién:** Administrador técnico.  
**Cuándo:** Una sola vez, al comenzar.

1. En Configuración, escribe los datos de la iglesia y la fecha desde la que se registra.
2. Agrega al menos una custodia: la caja o la cuenta del banco.
3. Da los roles: un tesorero, un aprobador distinto y dos contadores.
4. Tesorería carga el saldo de apertura y un aprobador cierra esa carga.

**Por qué importa:** Con esto el sistema parte con los saldos reales y con los controles funcionando.

### Indicar quién es el presidente

**Quién:** Administrador técnico.  
**Cuándo:** Al comenzar y cada vez que la asamblea elige presidente.

1. Revisa que su ficha diga que integra el directorio, que tenga el rol de aprobador y que haya entrado una vez.
2. Revisa que el acuerdo de la asamblea que lo eligió esté en Acuerdos.
3. En Configuración, en Presidente, elige a la persona y el acuerdo, y toca «Guardar presidente».

**Por qué importa:** El estatuto pide que el presidente apruebe lo que sale de la cuenta de la iglesia. Sin él indicado, esos pagos esperan.

### Subir los comprobantes de la carga inicial

**Quién:** Tesorero.  
**Cuándo:** Una sola vez, después de importar la historia.

1. En un computador, abre Configuración y toca «Subir comprobantes de la carga».
2. Elige la carpeta completa que entregó la tesorería anterior y toca «Revisar carpeta».
3. Revisa qué archivo va con cada movimiento. Lo que no calza no se sube.
4. Toca el botón para subir y espera a que termine. Si algo falla, vuelve a intentarlo desde ahí.

**Por qué importa:** Así cada movimiento de la historia queda con su respaldo, igual que los nuevos.

### Ver mis aportes

**Quién:** Aportante.  
**Cuándo:** Cuando quieras.

1. En Mis aportes ves tus recibos y tus compromisos.
2. Si tesorería te entregó dinero, confirma ahí que lo recibiste.
3. Si algo no calza, habla con tesorería.

**Por qué importa:** Puedes comprobar por ti mismo que tu aporte quedó registrado.

## Palabras de la tesorería

| Palabra | Qué significa |
|---|---|
| Acuerdo | Una decisión del directorio o de la asamblea que autoriza un gasto. |
| Anular | Dejar sin efecto un registro equivocado. No se borra: queda marcado, con su motivo. |
| Aprobar | El visto bueno de un miembro del directorio para un movimiento que supera el tope. |
| Arqueo | Contar el dinero de una caja y compararlo con lo que dice el sistema. |
| Bitácora | El registro de todo lo que se hizo en el sistema y quién lo hizo. No se puede modificar. |
| Cartola | El detalle de movimientos de una cuenta que entrega el banco. |
| Cierre mensual | Dar por terminado un mes. Después de cerrarlo ya no se puede cambiar. |
| Comprobante | La boleta, la factura o la foto que respalda un movimiento. |
| Compromiso | Lo que una persona decide aportar cada cierto tiempo. |
| Conciliar | Comparar el registro con la cartola del banco, línea por línea. |
| Consentimiento | El permiso que da una persona para que la iglesia guarde sus datos. |
| Conteo | El registro de la ofrenda de una reunión, contada por dos personas. |
| Custodia | Dónde está el dinero: una caja o una cuenta del banco, y quién responde por ella. |
| Dar de baja | Sacar un bien del inventario en uso porque se vendió, se perdió o ya no sirve. Queda anotado con su fecha y su motivo; no se borra. |
| Deuda | Lo que la iglesia debe y cómo lo va pagando, cuota a cuota. |
| Egreso | Dinero que sale: un gasto o un pago. |
| Folio | El número correlativo que el sistema pone a cada registro. No se salta ni se repite. |
| Fondo | Para qué es el dinero. Por ejemplo, el fondo general o el fondo del templo. Cada peso pertenece a un solo fondo. |
| Ingreso | Dinero que entra. |
| Inventario | La lista de los bienes de la iglesia: qué son, cuántos hay, dónde están y quién los tiene. |
| Libro | La lista de todos los movimientos. |
| Meta | Cuánto se quiere pagar o reunir, y cuánto se lleva. |
| Movimiento | Cada entrada o salida de dinero que se anota. |
| Observación | Una pregunta o un reparo que deja la comisión revisora para que tesorería lo aclare. |
| Recibo | El comprobante que se entrega a quien aporta. Lleva un número que pone el sistema y un código para comprobar que es auténtico. |
| Saldo | Lo que queda: lo que entró menos lo que salió. Lo calcula el sistema; nadie lo escribe a mano. |
| Saldo de apertura | El dinero que había el día en que se empezó a usar el sistema. |
| Segundo factor | Un código del teléfono que se pide además de la contraseña. |
| Tope | El monto hasta el cual tesorería puede registrar sin pedir aprobación. Lo fija el directorio. |
| Traspaso | Dinero que se mueve de un fondo a otro, o de una custodia a otra. No es ingreso ni gasto. |

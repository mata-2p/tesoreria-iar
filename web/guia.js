// Guía de uso de la tesorería: qué hace cada rol, cómo se hace cada tarea y qué significa cada palabra.
// Es el único lugar donde está escrita. La app la muestra en «Guía» y en «Ayuda»; scripts/guia-md.mjs arma docs/guia-de-uso.md.
// Solo datos y funciones puras: no toca la página, así se puede probar y usar fuera del navegador.
// Regla de redacción: frases cortas, sin palabras de contador sin explicar, y cada paso empieza por lo que la persona hace.

export const ORDEN_ROLES = ['tesorero', 'contador', 'receptor', 'secretario', 'aprobador', 'revisor', 'admin', 'aportante'];

// Por rol: una frase, lo que hace, la regla que lo protege, cada cuánto, y sus tareas (la primera es la que conviene aprender primero).
export const ROLES_GUIA = {
  tesorero: {
    titulo: 'Tesorero',
    frase: 'Llevas el registro del dinero de la iglesia: lo que entra, lo que sale y dónde está.',
    haces: ['Recibes las ofrendas ya contadas y las dejas en la caja o en el banco.', 'Registras cada gasto con su comprobante.',
      'Pagas las cuotas de las deudas y sigues las metas.', 'Comparas el registro con la caja y con el banco.',
      'Preparas el cierre de cada mes para que el directorio lo apruebe.'],
    regla: 'Tú registras, otra persona aprueba y otra revisa. No es desconfianza: es lo que te protege si alguien pregunta.',
    ritmo: [['Cada semana', 'Recibir los conteos, registrar los gastos y adjuntar los comprobantes.'],
      ['Cada mes', 'Contar la caja, comparar con la cartola del banco y preparar el cierre.'],
      ['Cada año', 'Presentar el balance anual a la asamblea.']],
    procesos: ['recibir-conteo', 'registrar-gasto', 'pagar-cuota', 'agregar-deuda', 'inventario', 'arqueo', 'conciliar', 'cerrar-mes', 'corregir', 'registrar-acuerdo', 'metas', 'balance-anual', 'emitir-recibo', 'agregar-persona', 'comprobantes-carga']
  },
  contador: {
    titulo: 'Contador de ofrenda',
    frase: 'Cuentas la ofrenda de cada reunión junto a otra persona.',
    haces: ['Cuentas el efectivo y anotas las transferencias al terminar la reunión.',
      'Si otra persona contó primero, cuentas tú también, sin mirar su número, y lo confirmas.',
      'Dejas anotado el destino de la ofrenda.'],
    regla: 'Siempre cuentan dos. Así nadie queda solo con el dinero y nadie tiene que dar explicaciones después.',
    ritmo: [['Cada reunión', 'Contar la ofrenda o confirmar el conteo de la otra persona. También se registra cuando no hubo ofrenda.']],
    procesos: ['contar-ofrenda', 'confirmar-conteo', 'corregir']
  },
  receptor: {
    titulo: 'Receptor de aportes',
    frase: 'Recibes los aportes al fondo del templo y entregas un recibo por cada uno.',
    haces: ['Emites un recibo cada vez que alguien aporta. El número lo pone el sistema.',
      'Agregas a la persona si es su primer aporte y marcas su consentimiento.',
      'Anotas el compromiso de quien quiere aportar todos los meses.'],
    regla: 'Todo aporte lleva su recibo en el momento. Un aporte sin recibo no existe para la tesorería.',
    ritmo: [['Cada vez que recibes un aporte', 'Emitir el recibo e indicar dónde queda el dinero.']],
    procesos: ['emitir-recibo', 'agregar-persona', 'corregir']
  },
  secretario: {
    titulo: 'Secretario',
    frase: 'Dejas constancia de lo que el directorio acuerda y apoyas a tesorería en el registro.',
    haces: ['Registras los acuerdos del directorio o de la asamblea que autorizan gastos.',
      'Registras movimientos en los fondos que el directorio habilitó para secretaría.',
      'Confirmas entregas de dinero y firmas arqueos como segunda persona.'],
    regla: 'Un gasto importante se apoya en un acuerdo escrito. Sin acuerdo, el sistema lo deja a la vista.',
    ritmo: [['Después de cada reunión de directorio', 'Registrar los acuerdos que tocan dinero.'],
      ['Cuando haga falta', 'Registrar un gasto o firmar un arqueo.']],
    procesos: ['registrar-acuerdo', 'registrar-gasto', 'arqueo', 'corregir', 'agregar-persona']
  },
  aprobador: {
    titulo: 'Aprobador (directorio)',
    frase: 'Apruebas, en nombre del directorio, lo que tesorería no puede decidir sola.',
    haces: ['Apruebas o rechazas los movimientos que superan el tope fijado.', 'Resuelves las solicitudes de anulación.',
      'Cierras cada mes después de revisar lo que preparó tesorería.'],
    regla: 'Aprueba solo lo que entiendes y puedes respaldar. Si falta el comprobante o el acuerdo, pídelo antes.',
    ritmo: [['Cuando Inicio te avise', 'Revisar lo que espera tu aprobación.'], ['Cada mes', 'Cerrar el mes anterior dentro del plazo.']],
    procesos: ['aprobar', 'cerrar-mes', 'arqueo', 'balance-anual']
  },
  revisor: {
    titulo: 'Comisión revisora',
    frase: 'Revisas que el registro esté completo y respaldado, sin modificarlo.',
    haces: ['Puedes leer todo: movimientos, comprobantes, recibos y la bitácora.',
      'Dejas una observación cuando algo no calza o falta un respaldo.', 'Compruebas que nadie alteró los registros.'],
    regla: 'Miras, preguntas y dejas constancia. No corriges: eso lo hace tesorería, y queda registrado.',
    ritmo: [['Durante el año', 'Revisar por muestreo y dejar observaciones.'],
      ['Antes de la asamblea', 'Revisar el balance anual y que las observaciones estén aclaradas.']],
    procesos: ['revisar', 'balance-anual']
  },
  admin: {
    titulo: 'Administrador técnico',
    frase: 'Dejas el sistema listo y das acceso a cada persona.',
    haces: ['Configuras los datos de la iglesia y las reglas de control.', 'Creas los fondos y das a cada persona su rol.',
      'Revisas la lista de seguridad y que el respaldo funcione.'],
    regla: 'Administrar el sistema no es manejar el dinero. Por eso este rol no registra movimientos.',
    ritmo: [['Al comenzar', 'Completar los pasos para dejar lista la tesorería.'], ['Cuando cambia el equipo', 'Dar o quitar roles el mismo día.'],
      ['Cada mes', 'Mirar la revisión de seguridad en Configuración.']],
    procesos: ['puesta-en-marcha', 'agregar-persona', 'dar-rol', 'indicar-presidente']
  },
  aportante: {
    titulo: 'Aportante',
    frase: 'Ves tus propios aportes y recibos.',
    haces: ['Ves cuánto has aportado y tus compromisos.', 'Confirmas cuando tesorería te entrega dinero.'],
    regla: 'Solo tú y tesorería ven tu información.',
    ritmo: [],
    procesos: ['mis-aportes']
  }
};

// Cada tarea: cuándo se hace, los pasos, por qué importa y dónde se hace en la app.
// accion: ['m', diálogo, texto del botón] abre un formulario; ['v', pantalla, texto] lleva a una pantalla.
export const PROCESOS = [
  { id: 'contar-ofrenda', titulo: 'Contar una ofrenda', roles: ['contador'], cuando: 'Al terminar cada reunión, también si no hubo ofrenda.',
    pasos: ['Cuenta el efectivo con la otra persona presente.', 'Toca «Contar ofrenda» y elige la fecha y la reunión.',
      'Anota el efectivo contado y las transferencias que llegaron.', 'Elige el destino de la ofrenda y guarda.',
      'Avísale a la otra persona: tiene que confirmar el conteo con su propio usuario.'],
    porque: 'Dos conteos que coinciden dejan claro cuánto se recibió, sin depender de la memoria de nadie.',
    accion: ['m', 'conteo-nuevo', 'Contar ofrenda'] },
  { id: 'confirmar-conteo', titulo: 'Confirmar el conteo de otra persona', roles: ['contador'], cuando: 'Cuando otra persona ya registró su conteo.',
    pasos: ['Cuenta tú el dinero, sin mirar el número de la otra persona.', 'En Ofrendas, abre el conteo que espera confirmación.',
      'Anota lo que te dio a ti y guarda.', 'Si los números no coinciden, vuelvan a contar juntos.'],
    porque: 'Si el segundo número se copia del primero, el control no sirve.',
    accion: ['v', 'ofrendas', 'Ir a Ofrendas'] },
  { id: 'recibir-conteo', titulo: 'Recibir una ofrenda ya contada', roles: ['tesorero'], cuando: 'Cuando los dos contadores confirmaron.',
    pasos: ['En Ofrendas, abre el conteo confirmado.', 'Elige la caja donde queda el efectivo y la cuenta que recibió las transferencias.',
      'Guarda: el sistema anota los ingresos por ti.'],
    porque: 'Desde ese momento el dinero queda a tu cargo y aparece en los saldos.',
    accion: ['v', 'ofrendas', 'Ir a Ofrendas'] },
  { id: 'emitir-recibo', titulo: 'Emitir un recibo por un aporte', roles: ['receptor', 'tesorero'], cuando: 'Cada vez que alguien aporta al fondo del templo.',
    pasos: ['Toca «Emitir recibo» y busca a la persona. Si es su primera vez, agrégala antes.', 'Elige el concepto, el monto y cómo pagó.',
      'Indica dónde queda el dinero y guarda.', 'Entrega o envía el recibo. Lleva un código para comprobar que es auténtico.'],
    porque: 'El recibo protege a quien aporta y a quien recibe.',
    accion: ['m', 'recibo-nuevo', 'Emitir recibo'] },
  { id: 'registrar-gasto', titulo: 'Registrar un gasto', roles: ['tesorero', 'secretario'], cuando: 'El mismo día en que se paga, o lo antes posible.',
    pasos: ['Toca «Registrar movimiento» y elige «Egreso».', 'Elige el fondo y la categoría, y escribe el monto.',
      'Describe en pocas palabras qué se pagó y a quién.', 'Indica de qué caja o cuenta salió el dinero y guarda.',
      'Abre el movimiento y toca «Adjuntar comprobante». Si no hay boleta, toca «Justificar» y explica por qué.'],
    porque: 'Un gasto con comprobante se explica solo. Sin comprobante queda como pendiente hasta que se aclare.',
    nota: 'Si el monto supera el tope fijado por el directorio, el gasto queda esperando a un aprobador.',
    accion: ['m', 'mov-nuevo', 'Registrar movimiento'] },
  { id: 'pagar-cuota', titulo: 'Pagar una cuota de una deuda', roles: ['tesorero'], cuando: 'Antes de que venza la cuota. Inicio avisa una semana antes.',
    pasos: ['En Deudas, busca la deuda y mira la próxima cuota.', 'Toca «Registrar pago» y revisa el monto y de dónde sale el dinero.',
      'Guarda y adjunta el comprobante del pago.'],
    porque: 'El avance de la deuda y de su meta se calcula solo desde estos pagos.',
    accion: ['v', 'obligaciones', 'Ir a Deudas'] },
  { id: 'agregar-deuda', titulo: 'Registrar un préstamo o una hipoteca', roles: ['tesorero'], cuando: 'Cuando la iglesia pide dinero prestado o hipoteca un bien.',
    pasos: ['Revisa que el acuerdo de la asamblea esté en Acuerdos. Si no, regístralo primero.', 'En Deudas, toca «Agregar deuda» y anota el monto, el acreedor y desde cuándo.',
      'Elige el acuerdo de la asamblea que la autorizó y guarda.', 'Si tiene cuotas, carga su calendario.'],
    porque: 'El estatuto pide que la asamblea apruebe un préstamo o una hipoteca. Sin su acuerdo, la deuda queda en los pendientes del mes.',
    accion: ['m', 'oblig-nueva', 'Agregar deuda'] },
  { id: 'inventario', titulo: 'Anotar un bien en el inventario', roles: ['tesorero'], cuando: 'Cuando la iglesia compra o recibe algo que dura: equipos, instrumentos, muebles.',
    pasos: ['En Inventario, toca «Agregar bien».', 'Escribe qué es, cuántos hay, dónde está y quién lo tiene.', 'Si se compró con un gasto del libro, elígelo en «Pagado con».',
      'Si se vende, se pierde o ya no sirve, ábrelo y toca «Dar de baja», con el motivo.'],
    porque: 'El estatuto pide al tesorero llevar el inventario de los bienes. Entra al balance anual.',
    accion: ['m', 'bien-nuevo', 'Agregar bien'] },
  { id: 'arqueo', titulo: 'Contar la caja (arqueo)', roles: ['tesorero', 'secretario', 'aprobador'], cuando: 'Una vez al mes, y cada vez que cambie quien guarda la caja.',
    pasos: ['Cuenta el dinero de la caja con otra persona presente.', 'En Saldos y arqueo, toca «Registrar arqueo», elige la caja y anota lo contado.',
      'El sistema lo compara con lo que debería haber y muestra la diferencia.', 'La otra persona entra con su usuario y toca «Confirmar como segunda persona».'],
    porque: 'Comprueba que el dinero que dice el sistema es el que hay de verdad.',
    accion: ['v', 'saldos', 'Ir a Saldos y arqueo'] },
  { id: 'conciliar', titulo: 'Comparar con el banco', roles: ['tesorero'], cuando: 'Cada lunes, con las transferencias de la semana. Y al terminar el mes.',
    pasos: ['Descarga los movimientos en Excel. En Mercado Pago están en Reportes, como «Estado de cuenta».', 'En Cartola, toca «Importar cartola» y elige la cuenta y el archivo.',
      'En cada abono, revisa quién dice el sistema que es y para qué. Si no estás seguro, pregúntale a la persona.', 'Si es del templo, toca «Emitir recibo». Si es ofrenda, toca «Registrar ofrenda». El monto y la fecha ya vienen puestos.',
      'Si aparece «Ya registrado, para unir», elige ese movimiento: así no queda anotado dos veces.'],
    porque: 'Si el banco y el registro dicen lo mismo, no falta ni sobra nada.',
    accion: ['v', 'cartola', 'Ir a Cartola'] },
  { id: 'cerrar-mes', titulo: 'Cerrar el mes', roles: ['tesorero', 'aprobador'], cuando: 'Al terminar cada mes, dentro del plazo que fijó el directorio.',
    pasos: ['Tesorería: en Cierre mensual, toca «Revisar pendientes» y resuelve lo que aparezca.', 'Tesorería: toca «Preparar cierre».',
      'Aprobador: revisa el resumen y toca «Cerrar el mes».', 'Si el directorio lo decide, toquen «Publicar resumen a la congregación».'],
    porque: 'Un mes cerrado ya no cambia. Lo que se informó es lo que quedó.',
    accion: ['v', 'cierre', 'Ir a Cierre mensual'] },
  { id: 'aprobar', titulo: 'Aprobar o rechazar', roles: ['aprobador'], cuando: 'Cuando Inicio muestre «Por aprobar».',
    pasos: ['Abre Por aprobar y revisa cada movimiento: el monto, el comprobante y el acuerdo.', 'Aprueba si está respaldado. Si no, rechaza y escribe qué falta.',
      'Las anulaciones se resuelven igual: aprobar o rechazar, con una nota.'],
    porque: 'Así lo importante no depende de una sola persona.',
    nota: 'Lo que sale de la cuenta de la iglesia lo aprueba el presidente. Si es para él o su familia, lo aprueba otro aprobador.',
    accion: ['v', 'aprobar', 'Ir a Por aprobar'] },
  { id: 'corregir', titulo: 'Corregir un error', roles: ['tesorero', 'secretario', 'receptor', 'contador'], cuando: 'Apenas notes el error.',
    pasos: ['Abre el registro equivocado, toca «Pedir anulación» y escribe el motivo.', 'Un aprobador revisa la solicitud y la resuelve.',
      'Registra de nuevo el dato correcto.'],
    porque: 'Nada se borra: el error y su corrección quedan a la vista. Eso es lo que hace confiable el registro.',
    accion: null },
  { id: 'registrar-acuerdo', titulo: 'Registrar un acuerdo', roles: ['secretario', 'tesorero'], cuando: 'Después de la reunión en que se tomó.',
    pasos: ['Toca «Registrar acuerdo».', 'Anota la fecha, quién lo tomó, su número y de qué trata.',
      'Al registrar un gasto, elige ese acuerdo como respaldo.'],
    porque: 'El acuerdo muestra que el gasto lo decidió quien correspondía.',
    accion: ['m', 'acuerdo-nuevo', 'Registrar acuerdo'] },
  { id: 'metas', titulo: 'Mostrar el avance de una meta', roles: ['tesorero'], cuando: 'Cuando la iglesia quiere seguir una deuda o una campaña.',
    pasos: ['En Metas, toca «Crear meta» y elige la deuda o el fondo que mide.', 'Decide quién la ve: solo tesorería, los miembros o cualquiera con el enlace.',
      'El avance se actualiza solo con cada pago o ingreso aprobado.'],
    porque: 'Mostrar el avance anima a la congregación y evita preguntas repetidas.',
    accion: ['v', 'metas', 'Ir a Metas'] },
  { id: 'balance-anual', titulo: 'Presentar el balance anual', roles: ['tesorero', 'aprobador', 'revisor'], cuando: 'Para la asamblea de cada año.',
    pasos: ['Comprueba que todos los meses del año estén cerrados.', 'En Balance anual, elige el año.', 'Toca «Imprimir o guardar PDF».'],
    porque: 'Es la cuenta que el estatuto pide rendir a la asamblea.',
    accion: ['v', 'balance', 'Ir a Balance anual'] },
  { id: 'revisar', titulo: 'Revisar la tesorería', roles: ['revisor'], cuando: 'Durante el año y antes de la asamblea.',
    pasos: ['Recorre el Libro y abre algunos movimientos: mira su comprobante.', 'En Revisión, toca «Verificar huellas» para comprobar que nada fue alterado.',
      'Si algo no calza, toca «Nueva observación» y descríbelo.', 'Cuando tesorería responda, marca la observación como aclarada.'],
    porque: 'Una revisión independiente da tranquilidad a la congregación y también al tesorero.',
    accion: ['v', 'revision', 'Ir a Revisión'] },
  { id: 'agregar-persona', titulo: 'Agregar a una persona', roles: ['admin', 'tesorero', 'receptor', 'secretario'], cuando: 'Antes de su primer aporte o de darle un rol.',
    pasos: ['Toca «Agregar persona».', 'Escribe sus nombres y apellidos. El teléfono y el correo son opcionales.',
      'Si tendrá usuario, deja el consentimiento sin marcar: lo acepta ella al entrar. Si no, márcalo solo cuando te autorice.'],
    porque: 'La ley pide el permiso de la persona para guardar sus datos.',
    accion: ['m', 'persona-nueva', 'Agregar persona'] },
  { id: 'dar-rol', titulo: 'Dar acceso y un rol', roles: ['admin'], cuando: 'Cuando alguien asume una tarea en la tesorería.',
    pasos: ['Agrega a la persona con su correo.', 'En Personas, abre su ficha, toca «Roles y acceso» y marca su rol. Deja marcado el envío del correo y guarda.',
      'Le llega una invitación para crear su contraseña. Al entrar, acepta el aviso de datos.', 'Si no le llega, que revise el correo no deseado, o toca «Enviar otra invitación» en su ficha.', 'Cuando deje la tarea, quítale el rol el mismo día.'],
    porque: 'Cada persona entra con su propio usuario: así queda claro quién hizo qué.',
    accion: ['v', 'personas', 'Ir a Personas'] },
  { id: 'puesta-en-marcha', titulo: 'Dejar lista la tesorería', roles: ['admin'], cuando: 'Una sola vez, al comenzar.',
    pasos: ['En Configuración, escribe los datos de la iglesia y la fecha desde la que se registra.', 'Agrega al menos una custodia: la caja o la cuenta del banco.',
      'Da los roles: un tesorero, un aprobador distinto y dos contadores.', 'Tesorería carga el saldo de apertura y un aprobador cierra esa carga.'],
    porque: 'Con esto el sistema parte con los saldos reales y con los controles funcionando.',
    accion: ['v', 'config', 'Ir a Configuración'] },
  { id: 'indicar-presidente', titulo: 'Indicar quién es el presidente', roles: ['admin'], cuando: 'Al comenzar y cada vez que la asamblea elige presidente.',
    pasos: ['Revisa que su ficha diga que integra el directorio, que tenga el rol de aprobador y que haya entrado una vez.', 'Revisa que el acuerdo de la asamblea que lo eligió esté en Acuerdos.',
      'En Configuración, en Presidente, elige a la persona y el acuerdo, y toca «Guardar presidente».'],
    porque: 'El estatuto pide que el presidente apruebe lo que sale de la cuenta de la iglesia. Sin él indicado, esos pagos esperan.',
    accion: ['v', 'config', 'Ir a Configuración'] },
  { id: 'comprobantes-carga', titulo: 'Subir los comprobantes de la carga inicial', roles: ['tesorero'], cuando: 'Una sola vez, después de importar la historia.',
    pasos: ['En un computador, abre Configuración y toca «Subir comprobantes de la carga».', 'Elige la carpeta completa que entregó la tesorería anterior y toca «Revisar carpeta».',
      'Revisa qué archivo va con cada movimiento. Lo que no calza no se sube.', 'Toca el botón para subir y espera a que termine. Si algo falla, vuelve a intentarlo desde ahí.'],
    porque: 'Así cada movimiento de la historia queda con su respaldo, igual que los nuevos.',
    accion: ['m', 'comprobantes', 'Subir comprobantes de la carga'] },
  { id: 'mis-aportes', titulo: 'Ver mis aportes', roles: ['aportante'], cuando: 'Cuando quieras.',
    pasos: ['En Mis aportes ves tus recibos y tus compromisos.', 'Si tesorería te entregó dinero, confirma ahí que lo recibiste.',
      'Si algo no calza, habla con tesorería.'],
    porque: 'Puedes comprobar por ti mismo que tu aporte quedó registrado.',
    accion: ['v', 'mios', 'Ir a Mis aportes'] }
];

// Palabras de la tesorería, en simple. La clave es interna; se muestra el primer texto.
export const GLOSARIO = {
  fondo: ['Fondo', 'Para qué es el dinero. Por ejemplo, el fondo general o el fondo del templo. Cada peso pertenece a un solo fondo.'],
  inventario: ['Inventario', 'La lista de los bienes de la iglesia: qué son, cuántos hay, dónde están y quién los tiene.'],
  baja: ['Dar de baja', 'Sacar un bien del inventario en uso porque se vendió, se perdió o ya no sirve. Queda anotado con su fecha y su motivo; no se borra.'],
  custodia: ['Custodia', 'Dónde está el dinero: una caja o una cuenta del banco, y quién responde por ella.'],
  conteo: ['Conteo', 'El registro de la ofrenda de una reunión, contada por dos personas.'],
  recibo: ['Recibo', 'El comprobante que se entrega a quien aporta. Lleva un número que pone el sistema y un código para comprobar que es auténtico.'],
  movimiento: ['Movimiento', 'Cada entrada o salida de dinero que se anota.'],
  ingreso: ['Ingreso', 'Dinero que entra.'],
  egreso: ['Egreso', 'Dinero que sale: un gasto o un pago.'],
  traspaso: ['Traspaso', 'Dinero que se mueve de un fondo a otro, o de una custodia a otra. No es ingreso ni gasto.'],
  comprobante: ['Comprobante', 'La boleta, la factura o la foto que respalda un movimiento.'],
  folio: ['Folio', 'El número correlativo que el sistema pone a cada registro. No se salta ni se repite.'],
  libro: ['Libro', 'La lista de todos los movimientos.'],
  saldo: ['Saldo', 'Lo que queda: lo que entró menos lo que salió. Lo calcula el sistema; nadie lo escribe a mano.'],
  apertura: ['Saldo de apertura', 'El dinero que había el día en que se empezó a usar el sistema.'],
  arqueo: ['Arqueo', 'Contar el dinero de una caja y compararlo con lo que dice el sistema.'],
  cartola: ['Cartola', 'El detalle de movimientos de una cuenta que entrega el banco.'],
  conciliar: ['Conciliar', 'Comparar el registro con la cartola del banco, línea por línea.'],
  cierre: ['Cierre mensual', 'Dar por terminado un mes. Después de cerrarlo ya no se puede cambiar.'],
  anular: ['Anular', 'Dejar sin efecto un registro equivocado. No se borra: queda marcado, con su motivo.'],
  aprobar: ['Aprobar', 'El visto bueno de un miembro del directorio para un movimiento que supera el tope.'],
  tope: ['Tope', 'El monto hasta el cual tesorería puede registrar sin pedir aprobación. Lo fija el directorio.'],
  acuerdo: ['Acuerdo', 'Una decisión del directorio o de la asamblea que autoriza un gasto.'],
  compromiso: ['Compromiso', 'Lo que una persona decide aportar cada cierto tiempo.'],
  deuda: ['Deuda', 'Lo que la iglesia debe y cómo lo va pagando, cuota a cuota.'],
  meta: ['Meta', 'Cuánto se quiere pagar o reunir, y cuánto se lleva.'],
  bitacora: ['Bitácora', 'El registro de todo lo que se hizo en el sistema y quién lo hizo. No se puede modificar.'],
  observacion: ['Observación', 'Una pregunta o un reparo que deja la comisión revisora para que tesorería lo aclare.'],
  consentimiento: ['Consentimiento', 'El permiso que da una persona para que la iglesia guarde sus datos.'],
  segundofactor: ['Segundo factor', 'Un código del teléfono que se pide además de la contraseña.']
};

// Qué ayuda corresponde a cada pantalla: sus tareas y las palabras que aparecen en ella.
export const GUIA_VISTA = {
  inicio: { procesos: [], palabras: ['fondo', 'custodia', 'saldo', 'comprobante', 'arqueo', 'cierre'] },
  ofrendas: { procesos: ['contar-ofrenda', 'confirmar-conteo', 'recibir-conteo'], palabras: ['conteo', 'custodia', 'folio'] },
  recibos: { procesos: ['emitir-recibo', 'agregar-persona'], palabras: ['recibo', 'compromiso', 'folio', 'consentimiento'] },
  libro: { procesos: ['registrar-gasto', 'corregir'], palabras: ['movimiento', 'ingreso', 'egreso', 'traspaso', 'comprobante', 'anular', 'folio'] },
  saldos: { procesos: ['arqueo'], palabras: ['saldo', 'custodia', 'arqueo', 'fondo'] },
  aprobar: { procesos: ['aprobar'], palabras: ['aprobar', 'tope', 'anular', 'acuerdo'] },
  cierre: { procesos: ['cerrar-mes'], palabras: ['cierre', 'comprobante', 'arqueo', 'conciliar'] },
  balance: { procesos: ['balance-anual'], palabras: ['saldo', 'fondo', 'cierre'] },
  obligaciones: { procesos: ['pagar-cuota', 'agregar-deuda'], palabras: ['deuda', 'meta', 'comprobante', 'acuerdo'] },
  inventario: { procesos: ['inventario'], palabras: ['inventario', 'baja'] },
  metas: { procesos: ['metas'], palabras: ['meta', 'deuda', 'fondo'] },
  personas: { procesos: ['agregar-persona', 'dar-rol'], palabras: ['consentimiento', 'compromiso'] },
  acuerdos: { procesos: ['registrar-acuerdo'], palabras: ['acuerdo'] },
  revision: { procesos: ['revisar'], palabras: ['observacion', 'bitacora', 'comprobante'] },
  cartola: { procesos: ['conciliar'], palabras: ['cartola', 'conciliar', 'custodia'] },
  bitacora: { procesos: ['revisar'], palabras: ['bitacora'] },
  config: { procesos: ['puesta-en-marcha', 'indicar-presidente', 'comprobantes-carga'], palabras: ['custodia', 'fondo', 'apertura', 'tope', 'segundofactor'] },
  mios: { procesos: ['mis-aportes'], palabras: ['recibo', 'compromiso'] },
  cuenta: { procesos: [], palabras: ['segundofactor'] },
  guia: { procesos: [], palabras: [] }
};

// Recorrido de primera vez: qué es cada parte de la pantalla de entrada. Cada parada apunta a un bloque real y lo explica en una frase.
// La lista sirve para todos los roles: las paradas cuyo bloque no existe para un rol se saltan solas.
export const RECORRIDO_INICIO = [
  { sel: '#hero', titulo: 'Los saldos', texto: 'Cuánto hay en cada fondo. Lo calcula el sistema desde lo registrado; nadie lo escribe a mano.' },
  { sel: '#nav', titulo: 'El menú', texto: 'Las secciones de la tesorería. Solo aparecen las que corresponden a tu rol.' },
  { sel: '#view [data-t="listo"]', titulo: 'Los pasos para empezar', texto: 'Lo que falta para dejar lista la tesorería. Toca un paso para ir a donde se hace.' },
  { sel: '#view .acts', titulo: 'Lo que más harás', texto: 'Los botones grandes abren lo que harás más seguido. Cada uno dice lo que hace.' },
  { sel: '#view .toca', titulo: 'Lo que te toca ahora', texto: 'Lo que espera por ti hoy. Un botón te lleva a hacerlo y «¿Cómo se hace?» te muestra los pasos.' },
  { sel: '#view [data-t="esperan"]', titulo: 'Conteos por confirmar', texto: 'Si otra persona contó primero, aquí aparece su conteo para que anotes el tuyo.' },
  { sel: '#view [data-t="aportes"]', titulo: 'Tus aportes', texto: 'Tus compromisos y, más abajo, tus recibos. Solo tú y tesorería ven esta información.' },
  { sel: '#ayuda', titulo: 'Ayuda, siempre aquí', texto: 'En cualquier pantalla, este botón muestra paso a paso lo que se hace ahí. También repite este recorrido.' }
];
// Para qué sirve cada pantalla, en una frase (primera parada de su recorrido).
export const VISTA_PARA = {
  inicio: 'Lo que te toca hoy, los pendientes y dónde está el dinero.',
  ofrendas: 'El registro de la ofrenda de cada reunión, contada por dos personas.',
  recibos: 'Los recibos de los aportes al fondo del templo, cada uno con su número.',
  libro: 'Todos los movimientos de dinero, del más nuevo al más antiguo.',
  saldos: 'Cuánto hay en cada fondo y en cada caja o cuenta, y los arqueos.',
  aprobar: 'Lo que espera el visto bueno de un miembro del directorio.',
  cierre: 'El cierre de cada mes: qué falta, quién lo prepara y quién lo cierra.',
  balance: 'El resumen del año, listo para presentarlo a la asamblea.',
  obligaciones: 'Lo que la iglesia debe, con sus cuotas y sus pagos.',
  inventario: 'Los bienes de la iglesia: qué son, dónde están y en qué estado.',
  metas: 'Cuánto se lleva pagado o reunido, y cuánto falta.',
  personas: 'Las personas y entidades con las que trabaja la tesorería.',
  acuerdos: 'Las decisiones del directorio o de la asamblea que respaldan gastos.',
  revision: 'El espacio de la comisión revisora: observaciones, huellas y exportación.',
  cartola: 'La comparación entre lo que dice el banco y lo registrado.',
  bitacora: 'El registro de todo lo que se hizo y quién lo hizo. No se puede modificar.',
  config: 'Los datos de la iglesia, las reglas de control y la revisión de seguridad.',
  mios: 'Tus compromisos, tus aportes y tus recibos.',
  cuenta: 'Tu contraseña y el segundo factor de tu usuario.',
  guia: 'Tu rol, cada tarea paso a paso y las palabras de la tesorería.'
};
// El botón principal de cada pantalla (el formulario que abre) y qué se hace con él (segunda parada).
export const VISTA_BOTON = {
  ofrendas: ['conteo-nuevo', 'Abre el formulario para anotar un conteo. Se usa al terminar cada reunión.'],
  recibos: ['recibo-nuevo', 'Abre el formulario del recibo. Se usa cada vez que alguien aporta.'],
  saldos: ['arqueo-nuevo', 'Anota lo que contaste en la caja para compararlo con lo que dice el sistema.'],
  obligaciones: ['oblig-nueva', 'Agrega una deuda, con su monto y su fecha de inicio.'],
  inventario: ['bien-nuevo', 'Anota un bien: qué es, cuántos hay, dónde está y quién lo tiene.'],
  metas: ['meta', 'Crea una meta para seguir el pago de una deuda o una campaña.'],
  personas: ['persona-nueva', 'Agrega a una persona. Si tendrá usuario, acepta el aviso de datos al entrar.'],
  acuerdos: ['acuerdo-nuevo', 'Anota un acuerdo para usarlo después como respaldo de un gasto.'],
  revision: ['obs-nueva', 'Deja por escrito una pregunta o un reparo para que tesorería lo aclare.'],
  cartola: ['cartola-imp', 'Sube la cartola del banco para compararla línea por línea.']
};

export const proceso = id => PROCESOS.find(p => p.id === id) || null;
// Los roles de una persona, en el orden de la guía. Quien no tiene un rol en la tesorería es aportante.
export const rolesDeGuia = roles => { const l = ORDEN_ROLES.filter(r => r !== 'aportante' && (roles || []).includes(r)); return l.length ? l : ['aportante']; };
// Las tareas de un conjunto de roles, sin repetir y en el orden en que conviene aprenderlas.
export const procesosDe = roles => [...new Set(rolesDeGuia(roles).flatMap(r => ROLES_GUIA[r].procesos))].map(proceso).filter(Boolean);
export const puedeHacer = (p, roles) => p.roles.some(r => rolesDeGuia(roles).includes(r));

// Aviso de datos personales que cada persona acepta o no, con un botón, en su primer ingreso (Ley 19.628 y Ley 21.719).
// Si cambia el texto, sube la versión: la app vuelve a pedir la respuesta a todos, y la base guarda la versión y la huella del texto.
// Una abogada revisó el texto en diciembre de 2026. Si cambia algo de fondo, que lo vuelva a revisar alguien con formación en derecho.
// Hoy rige la Ley 19.628; su reforma, la Ley 21.719, rige desde el 15-10-2027 (Ley 21.855). Al llegar esa fecha, revisa el aviso.
export const AVISO_DATOS = {
  version: '2026-12.1',
  resumen: [
    'Guardamos tu nombre, tu contacto y, si lo das, tu RUT; tus aportes, compromisos y recibos; y lo que haces en la app.',
    'Es solo para llevar la tesorería de la iglesia: registrar ofrendas y aportes, emitir tus recibos y rendir cuentas.',
    'Que aportes a una iglesia revela tu fe, y la Ley 19.628 lo trata como un dato sensible: nos exige tu autorización para guardarlo.',
    'Tus aportes con tu nombre solo los ven tesorería, quienes aprueban y la comisión revisora. La congregación ve solo totales, sin nombres.',
    'No entregamos tus datos a nadie fuera de la iglesia, salvo que una ley lo exija.',
    'Puedes pedir ver, corregir o borrar tus datos, y retirar esta autorización cuando quieras desde «Mi cuenta».'
  ],
  detalle: [
    ['Quién es responsable', 'La iglesia, a través de su tesorería. Para cualquier pregunta o solicitud sobre tus datos, habla con el tesorero o el secretario.'],
    ['Qué datos', 'Nombre, correo y teléfono; RUT solo si un trámite lo pide; tu grupo familiar y si integras el directorio; tus aportes, compromisos, recibos y cuotas; y un registro de lo que haces en la app, con fecha y hora.'],
    ['Para qué', 'Registrar ofrendas, diezmos y aportes; emitir y verificar tus recibos; llevar compromisos y cuotas; rendir cuentas a la asamblea y a la comisión revisora; y cumplir obligaciones contables y tributarias. No se usan para nada más.'],
    ['Con qué autorización', 'Con tu consentimiento, que das al tocar «Acepto». La app guarda la fecha, la versión de este aviso y tu usuario.'],
    ['Qué dice la ley', 'La Ley 19.628, sobre protección de la vida privada, permite guardar datos personales solo con la autorización expresa de la persona, después de informarle para qué se usarán (artículo 4). Los datos sensibles, como los que revelan las creencias religiosas, solo se pueden tratar con ese consentimiento o si una ley lo autoriza (artículo 10). Desde el 15 de octubre de 2027 rige su reforma, la Ley 21.719, que refuerza estos derechos y crea una agencia que los fiscaliza.'],
    ['Quién los ve', 'Tú ves todo lo tuyo. Tesorería, quienes aprueban y la comisión revisora ven los aportes con nombre. Quienes cuentan las ofrendas y el secretario no los ven. La congregación ve solo resúmenes sin nombres.'],
    ['Dónde se guardan', 'En un servicio de base de datos en la nube (Supabase), con acceso solo con usuario y contraseña y una copia de respaldo cifrada. Los servidores pueden estar fuera de Chile.'],
    ['Por cuánto tiempo', 'Mientras participes de la iglesia. Los registros contables se guardan al menos 6 años, como pide la ley tributaria. Si pides borrar tus datos, los montos quedan sin tu nombre para que las cuentas sigan cuadrando.'],
    ['Tus derechos', 'Pedir ver tus datos, corregirlos, borrarlos u oponerte a un uso, y retirar tu autorización cuando quieras. Retirarla no cambia lo hecho antes. Si no te responden, puedes reclamar ante la autoridad que corresponda.']
  ],
  // Texto oficial en la Biblioteca del Congreso Nacional (bcn.cl). Solo direcciones https de bcn.cl.
  leyes: [
    ['Ley 19.628', 'https://www.bcn.cl/leychile/navegar?idNorma=141599'],
    ['Ley 21.719', 'https://www.bcn.cl/leychile/navegar?idNorma=1209272']
  ]
};

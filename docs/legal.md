# Notas legales y de cumplimiento (Chile)

Resumen de cómo el sistema apoya las obligaciones que suelen aplicar a una entidad religiosa en Chile. **No es asesoría legal ni tributaria**: revísalo con un contador o abogado, en especial si la iglesia tiene ingresos distintos de diezmos y ofrendas.

Revisado en diciembre de 2026.

## Datos personales

**Ley 19.628 (vigente).** Que una persona aporte a una iglesia revela su creencia religiosa, que la ley considera un **dato sensible**. Por eso el sistema:

- Exige registrar el **consentimiento** (fecha y forma) antes de guardar a una persona. La base de datos rechaza el registro sin consentimiento. Las empresas y entidades no lo necesitan.
- Quien tiene **usuario en la app** da su consentimiento él mismo: en su primer ingreso lee el aviso de datos (`AVISO_DATOS` en `web/guia.js`) y toca «Acepto» o «No acepto». La base guarda cada respuesta en `consentimientos`, sin poder editarla ni borrarla: persona, fecha y hora, versión del aviso y huella SHA-256 de su texto. Si el aviso cambia de versión, se vuelve a pedir. Sin aceptar, la cuenta no se puede usar. En **Mi cuenta** se retira con un botón, tan fácil como se dio; tesorería ve el retiro en la ficha y hace «Retirar datos» con la persona. El aviso cita la Ley 19.628 (artículos 4 y 10) y enlaza al texto oficial de ella y de la Ley 21.719 en la Biblioteca del Congreso. Una abogada revisó el texto en diciembre de 2026; si cambia algo de fondo, que lo vuelva a revisar.
- Pide solo nombre y contacto; el **RUT es opcional**, solo si un trámite lo exige.
- Limita el acceso a los aportes individuales a quien los registra (receptor, tesorero), a los aprobadores y a la comisión revisora. Contadores y secretario no los ven, y el libro muestra el número de recibo sin el nombre. La **cartola** sigue la misma regla, porque el banco escribe en ella el nombre de quien transfiere.
- Si se instala el envío de correos, el servicio que los envía (por ejemplo Resend) recibe la dirección de correo de la persona y el texto del mensaje, nada más. Es un encargado del tratamiento, igual que Supabase: conviene nombrarlo en la próxima versión del aviso de datos.
- Cada **aportante** ve sus propios compromisos, aportes y recibos, y nada de otras personas. La congregación ve solo resúmenes agregados sin nombres.
- Permite **retirar los datos** sin romper la regla de no borrar: se eliminan nombre, contacto y RUT; los montos quedan en el libro sin identidad.
- Guarda las fotos y los PDF en almacenamiento privado, con enlaces que expiran.

Recomendación: usa una ficha simple de autorización ("autorizo a la iglesia a registrar mis aportes con mi nombre y RUT para fines de tesorería y para emitirme certificados") y súbela al registro del aportante. Quien prefiera dar sin identificarse simplemente no se registra: su aporte entra como ofrenda general.

**Ley 21.719 (nueva ley de datos personales).** Reemplaza el marco de la Ley 19.628 y suma deberes de seguridad, registro de actividades y una agencia fiscalizadora. Rige desde el 15 de octubre de 2027, fecha que fijó la Ley 21.855. El sistema ya cubre buena parte de lo que exige: consentimiento registrado (expreso y por un medio tecnológico, con su prueba), acceso mínimo por rol, bitácora de accesos y cambios, y anonimización. Al llegar esa fecha, revisa el aviso de datos de la app. Antes conviene redactar una breve política de privacidad de la iglesia y nombrar a una persona responsable.

Fuentes: [Ley 19.628](https://www.bcn.cl/leychile/navegar?idNorma=141599), [Ley 21.719](https://www.bcn.cl/leychile/navegar?idNorma=1209272), [Ley 21.855](https://www.bcn.cl/leychile/navegar?idLey=21855), [nota sobre la postergación](https://lawwwing.com/chile-postergacion-ley-21719-proteccion-datos/).

## Tributario

Según la [Circular N° 9 de 2012 del SII](https://www.sii.cl/documentos/circulares/2012/circu09.htm) sobre entidades religiosas de la Ley 19.638:

- Las ofrendas de los fieles se consideran **donaciones** y no constituyen renta.
- Las entidades religiosas **no están exentas** del impuesto a la renta si obtienen rentas, por ejemplo arriendos, ventas o intereses. En ese caso deben dar aviso de inicio de actividades, llevar contabilidad y declarar.
- Las donaciones pueden estar afectas al impuesto a las donaciones, con exenciones para el culto, ofrendas menores según la costumbre y donaciones de hasta 25 UTM sin insinuación.

Cómo ayuda el sistema:

- Las categorías marcadas como **posible renta** (arriendos y servicios cobrados, intereses) quedan señaladas para mostrárselas al contador.
- Los **recibos** del fondo del templo son comprobantes internos y verificables; no otorgan beneficio tributario.
- **Conservación (A11):** el SII puede revisar hasta 3 años atrás, y hasta 6 en algunos casos (Código Tributario, art. 200). Nada en el sistema se borra, pero mantén la cuenta de Supabase y los respaldos al menos 6 años.

## Control interno

Cómo el sistema cumple los requisitos de auditoría del documento de requerimientos. Cada uno tiene una prueba automática en `tests/`.

| Requisito | Cómo |
|---|---|
| Cuatro ojos | Quien registra no aprueba; nadie aprueba un pago a sí mismo o a un familiar; el tesorero no cierra el mes solo |
| Conteo por dos personas | El segundo contador anota su conteo sin ver el primero y deben coincidir; el tesorero confirma que recibió el dinero |
| A1 Bitácora inalterable | Altas, cambios (valor anterior y nuevo), aprobaciones, anulaciones, cierres, inicios de sesión y cambios de permisos. Nadie la edita ni la borra, tampoco el administrador |
| A2 Registros encadenados | Cada registro de la bitácora lleva la huella SHA-256 del anterior. «Verificar huellas» también reconstruye cada registro desde la bitácora y detecta cambios hechos directo en la base, indicando cuál |
| A3 Sello del cierre | Huella de todos los movimientos del mes; se imprime en el cierre y se puede recalcular |
| A4 Correlativos sin huecos | Folios por tipo de documento asignados por la base dentro de la misma transacción; un folio anulado sigue visible |
| A5 Anulación con motivo | Motivo obligatorio y aprobación de otra persona |
| A6 Respaldo íntegro | Huella y fecha de carga de cada archivo; los archivos no se reemplazan ni se borran |
| A7 Saldos reproducibles | Todo saldo es la suma de movimientos, y la app muestra esa suma |
| A8 Hora confiable | La fecha de registro la pone el servidor; las fechas se muestran en hora de Chile |
| A9 Exportación completa | Excel con todas las tablas y la bitácora, más zip de adjuntos con su índice de huellas |
| A10 Revisión permanente | Rol de comisión revisora de solo lectura, con observaciones y estados |
| A11 Conservación | Nada se elimina; respaldo diario cifrado fuera de Supabase |

# Notas legales y de cumplimiento (Chile)

Resumen de cómo el sistema apoya las obligaciones que suelen aplicar a una entidad religiosa en Chile. **No es asesoría legal ni tributaria**: revísalo con un contador o abogado, en especial si la iglesia tiene ingresos distintos de diezmos y ofrendas.

Revisado en diciembre de 2026.

## Datos personales

**Ley 19.628 (vigente).** Que una persona aporte a una iglesia revela su creencia religiosa, que la ley considera un **dato sensible**. Por eso el sistema:

- Exige registrar el **consentimiento** (fecha y forma) antes de guardar a un aportante con nombre o RUT. La base de datos rechaza el registro sin consentimiento.
- Limita el acceso: solo el rol **tesorero** ve aportantes y aportes. Ni la bitácora muestra esos datos a otros roles.
- Permite **acceso y rectificación**: el certificado anual muestra a la persona todo lo registrado a su nombre, y sus datos se pueden corregir.
- Permite **eliminación** mediante anonimización: se borran nombre, RUT y contacto; los montos se conservan sin identidad porque son parte de la contabilidad.
- Guarda las fotos y los PDF en almacenamiento privado, con enlaces que expiran.

Recomendación: usa una ficha simple de autorización ("autorizo a la iglesia a registrar mis aportes con mi nombre y RUT para fines de tesorería y para emitirme certificados") y súbela al registro del aportante. Quien prefiera dar sin identificarse simplemente no se registra: su aporte entra como ofrenda general.

**Ley 21.719 (nueva ley de datos personales).** Reemplaza el marco de la Ley 19.628 y suma deberes de seguridad, registro de actividades y una agencia fiscalizadora. Su entrada en vigencia estaba fijada para el 1 de diciembre de 2026; en noviembre de 2026 el Congreso despachó una postergación al 15 de octubre de 2027, que conviene confirmar en el Diario Oficial. El sistema ya cubre buena parte de lo que exige: consentimiento registrado, acceso mínimo por rol, bitácora de accesos y cambios, y anonimización. Antes de esa fecha conviene redactar una breve política de privacidad de la iglesia y nombrar a una persona responsable.

Fuentes: [Ley 19.628](https://www.bcn.cl/leychile/navegar?idNorma=141599), [Ley 21.719](https://www.bcn.cl/leychile/navegar?idLey=21719), [nota sobre la postergación](https://lawwwing.com/chile-postergacion-ley-21719-proteccion-datos/).

## Tributario

Según la [Circular N° 9 de 2012 del SII](https://www.sii.cl/documentos/circulares/2012/circu09.htm) sobre entidades religiosas de la Ley 19.638:

- Las ofrendas de los fieles se consideran **donaciones** y no constituyen renta.
- Las entidades religiosas **no están exentas** del impuesto a la renta si obtienen rentas, por ejemplo arriendos, ventas o intereses. En ese caso deben dar aviso de inicio de actividades, llevar contabilidad y declarar.
- Las donaciones pueden estar afectas al impuesto a las donaciones, con exenciones para el culto, ofrendas menores según la costumbre y donaciones de hasta 25 UTM sin insinuación.

Cómo ayuda el sistema:

- Las categorías marcadas como **"podría ser renta"** (arriendos y servicios cobrados, intereses) aparecen destacadas en los reportes para mostrárselas al contador.
- Las **donaciones grandes** (monto configurable, por defecto cerca de 25 UTM) generan un aviso en Aportantes.
- El **certificado de aportes** es informativo y lo dice expresamente: no otorga beneficio tributario.
- **Conservación:** el SII puede revisar hasta 3 años atrás, y hasta 6 en algunos casos (Código Tributario, art. 200). Nada en el sistema se borra, pero mantén la cuenta de Supabase y los respaldos al menos 6 años.

## Control interno

Buenas prácticas que el sistema hace cumplir o facilita:

| Práctica | Cómo |
|---|---|
| Conteo por dos personas | El acta exige dos firmas de personas distintas antes del depósito |
| Separación de funciones | Nadie aprueba un egreso que pidió o registró; nadie cierra su propia rendición |
| Respaldo de cada gasto | Foto de la boleta en cada egreso; el inicio muestra los egresos sin respaldo |
| Conciliación bancaria | Importación de cartola y cruce línea por línea |
| Registro inalterable | Bitácora encadenada con SHA-256 y verificable por el revisor |
| Rendición de cuentas | Reportes imprimibles para la asamblea |

Complementos fuera del sistema: un reglamento de tesorería aprobado por la iglesia y una cuenta bancaria con doble firma o doble aprobación.

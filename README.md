# Tesorería para iglesias

Sistema web gratuito para llevar la tesorería de una iglesia con trazabilidad completa: quién registró cada peso, quién lo aprobó, con qué respaldo y cuándo.

Pensado para iglesias en Chile (pesos chilenos, RUT, cartolas bancarias chilenas), pero sirve para cualquier organización sin fines de lucro.

## Qué hace

- **Actas de conteo de ofrendas.** Conteo por billete y moneda, desglose (diezmos, ofrenda general, ofrendas especiales) y firma de dos personas distintas. Quien no tiene cuenta firma en papel y el tesorero sube la foto.
- **Depósitos.** El tesorero registra el depósito con su comprobante y los ingresos se crean solos.
- **Ingresos y egresos con respaldo.** Cada movimiento lleva su boleta o factura, fotografiada desde el celular.
- **Aprobación de pagos.** Los egresos quedan pendientes hasta que el pastor o un revisor los aprueba, y nadie aprueba un gasto que pidió o registró.
- **Rendiciones de fondos.** Quien recibe dinero para una compra sube sus boletas; la devolución o el reembolso se registran solos.
- **Cartola bancaria.** Importas el archivo del banco (CSV o Excel), el sistema sugiere con qué calza cada línea, y lo que falta lo creas con un clic.
- **Aportantes por RUT.** Registro de diezmos identificados, visible solo para el tesorero, con consentimiento registrado, certificado anual y anonimización a pedido del titular.
- **Presupuesto contra lo real**, por categoría, con alertas cuando un gasto va adelantado.
- **Reportes** mensuales y anuales, imprimibles o en CSV, con aviso de ingresos que podrían ser renta tributable.
- **Bitácora inalterable.** Cada cambio queda registrado y encadenado con una huella SHA-256; un botón verifica que nadie alteró el historial.

## Cómo protege la información

Las reglas viven en la base de datos, no solo en la pantalla:

- La app no puede escribir en ninguna tabla directamente: todo cambio pasa por funciones que validan rol, estado y separación de funciones.
- Nada se borra. Los errores se anulan con motivo y quedan visibles.
- El conteo de un acta y el monto de un movimiento no se pueden modificar una vez creados.
- La seguridad a nivel de fila (RLS) hace que cada persona vea solo lo que su rol permite. Los datos de aportantes los ve únicamente el tesorero.
- Los respaldos (fotos y PDF) se guardan en almacenamiento privado y se abren con enlaces temporales.

## Arquitectura

| Pieza | Servicio | Costo |
|---|---|---|
| Base de datos, usuarios y archivos | [Supabase](https://supabase.com) (Postgres) | Plan gratuito |
| Sitio web (HTML, CSS y JS, sin compilar) | [Cloudflare Pages](https://pages.cloudflare.com) | Plan gratuito |
| Pruebas automáticas y respaldo semanal cifrado | GitHub Actions | Gratis en repos públicos |

```
supabase/schema.sql      Esquema completo: tablas, reglas, funciones y bitácora
web/                     La aplicación (index.html, app.js, styles.css)
scripts/build-config.sh  Genera web/config.js desde variables de entorno al publicar
tests/                   Pruebas de reglas contra un Postgres real
docs/                    Guía de puesta en marcha y notas legales
```

Este repositorio no contiene datos, claves ni la dirección del proyecto Supabase: se configuran como variables de entorno en Cloudflare y como secretos en GitHub.

## Puesta en marcha

Sigue la [guía paso a paso](docs/puesta-en-marcha.md). Toma unos 30 minutos y no requiere programar.

## Pruebas

Cada cambio corre en GitHub Actions: instala el esquema en un Postgres limpio, lo vuelve a instalar para confirmar que es repetible, y verifica más de 20 reglas (doble firma, nadie aprueba lo propio, no se puede borrar, bitácora detecta alteraciones, aportantes ocultos para otros roles, etc.).

Para correrlas en tu equipo con Postgres 16:

```sh
createdb prueba
psql -d prueba -f tests/supabase-stub.sql
psql -d prueba -f supabase/schema.sql
psql -d prueba -f tests/reglas.sql
```

## Aviso

Este software ayuda a ordenar la tesorería, pero no reemplaza la asesoría de un contador o abogado. Revisa [docs/legal.md](docs/legal.md).

## Licencia

MIT.

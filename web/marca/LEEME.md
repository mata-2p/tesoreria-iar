# Marca

Archivos del logo oficial y los íconos de la app. Las reglas de uso y la paleta están en [`docs/identidad.md`](../../docs/identidad.md).

Los `logo-*.png` son los originales entregados por la iglesia, recortados al borde y aligerados. Los `icono-*.png` se generan con el isotipo blanco sobre el color `--marca` de `web/styles.css`: los de la pestaña del navegador (`icono-32`, `icono-192`, `icono-512`) son un círculo con las esquinas transparentes; el de iPhone (`icono-180`) y el «maskable» de Android son cuadrados de borde a borde, porque el teléfono les da su propia forma y no admite transparencia; si cambia ese color, hay que volver a generarlos y actualizar `theme-color` en `index.html` y `manifest.webmanifest` (lo comprueba `tests/paleta.test.mjs`).

Para usar el sistema en otra iglesia, reemplaza estos archivos por los suyos con los mismos nombres.

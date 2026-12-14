# Marca

Archivos del logo oficial y los íconos de la app. Las reglas de uso y la paleta están en [`docs/identidad.md`](../../docs/identidad.md).

Los `logo-*.png` son los originales entregados por la iglesia, recortados al borde y aligerados. Los `icono-*.png` se generan con el isotipo blanco sobre el color `--marca` de `web/styles.css`; si cambia ese color, hay que volver a generarlos y actualizar `theme-color` en `index.html` y `manifest.webmanifest` (lo comprueba `tests/paleta.test.mjs`).

Para usar el sistema en otra iglesia, reemplaza estos archivos por los suyos con los mismos nombres.

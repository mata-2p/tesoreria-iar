# Librerías propias del sitio (observación 14 de la revisión)

Se sirven desde el mismo sitio en vez de un CDN, para que nadie externo pueda cambiar el código que corre con la sesión del tesorero.

| Archivo | Paquete npm | Huella del paquete (npm `dist.integrity`) |
|---|---|---|
| supabase-2.119.1.js | @supabase/supabase-js 2.119.1, `dist/umd/supabase.js` | sha512-uypIljL8NVQ6de+Z2F2qPW5HW2Isavh/NmpuqUo8AKpoj1NvbNZTy5sMeA0NWy/kXxcpwq94abKOvQnbjSkR0w== |
| fflate-0.8.2.js | fflate 0.8.2, `esm/browser.js` | sha512-cPJU47OaAoCbg0pBvzsgpTPhmhqI5eJjh/JIu8tPj5q+T7iLvW/JAYUqmE7KOB4R1ZyEhzBaIQpQpardBF5z8A== |
| xlsx-0.18.5.full.min.js | xlsx 0.18.5, `dist/xlsx.full.min.js` | sha512-dmg3LCjBPHZnQp5/F/+nnTa+miPJxUXB6vtk42YjBBKayDNagxGEeIdWApkYPOf3Z3pm3k62Knjzp7lMeTEtFQ== |

Para actualizar: `npm pack <paquete>@<versión>`, comparar la huella del .tgz con `npm view <paquete>@<versión> dist.integrity`, copiar el archivo y cambiar el nombre en `index.html`, `app.js` y `sw.js`.

Pendiente: xlsx 0.18.5 es la última versión publicada en npm y tiene avisos de seguridad conocidos al leer archivos de terceros. Solo se usa con planillas propias de la tesorería; conviene cambiarla por la versión que SheetJS publica en su propio sitio.

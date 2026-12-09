# postulantes

Mesa de Ingresos · Estado de postulantes (GitHub Pages: https://operacionesicb.github.io/postulantes/).
`index.html` lee la hoja de Google publicada como CSV y muestra el avance de cada postulante.

## Botón «Actualizar cursos» + extensión de Chrome

La carpeta [`extension/`](extension/) contiene una extensión de Chrome (Manifest V3, solo HTML/JS) que consulta la
plataforma de capacitación (icb.hr-solutions.cl) y devuelve el estado de los 3 cursos
(**C**lientes, **I**nducción, **M**anejo a la defensiva).

Flujo:
1. En la página, el botón **Actualizar cursos** toma los postulantes en «Enviado a curso» y se los pasa a la extensión.
2. La extensión, uno por uno: limpia la sesión del sitio → inicia sesión (usuario = RUT con guion, clave = 5 primeros dígitos) →
   entra a Capacitación → lee cursos y notas → cierra la pestaña.
3. La página muestra los resultados en las insignias C / I / M y en el contador `n/3`.

Los resultados quedan guardados **solo en el navegador de quien pulsa el botón** (localStorage); no se suben al repositorio.

### Instalación (una vez por computador)
1. Descarga/clona este repositorio.
2. Chrome → `chrome://extensions` → activar **Modo desarrollador** → **Cargar descomprimida** → elegir la carpeta `extension/`.
3. Abre la página de postulantes y usa **Actualizar cursos**.

### Ajuste de selectores
Todo lo específico de la plataforma está en `extension/config.js` (bloque `SELECTORS`). Ver `extension/README.md`.

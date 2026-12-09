# ICB – Monitor de Capacitación de Candidatos (extensión Chrome, MV3)

Extensión 100 % local (HTML + CSS + JS). Sin Python ni servidores.

## Archivos
- `manifest.json` – permisos y service worker.
- `config.js` – **selectores CSS y reglas** (lo único que debes editar).
- `background.js` – limpia sesión, abre pestaña, login, navega a Capacitación, extrae y cierra.
- `content.js` – código que corre dentro de la página de la plataforma.
- `dashboard.html` / `dashboard.js` – interfaz, cola secuencial, almacenamiento y CSV.

## Instalar
1. Descomprime la carpeta.
2. Chrome → `chrome://extensions` → activa **Modo desarrollador**.
3. **Cargar descomprimida** → elige la carpeta (la que contiene `manifest.json`).
4. Click en el icono de la extensión (puzzle → fijar) para abrir el dashboard.

## Ajustar selectores
1. Abre la plataforma, F12 → Elementos → flecha de inspección → click en el elemento.
2. Click derecho en el HTML → Copy → Copy selector. Pruébalo en Consola con `document.querySelectorAll('...')`.
3. Pégalo en `SELECTORS` de `config.js`.
4. En `chrome://extensions` presiona ↻ (recargar) en la tarjeta de la extensión.
5. En el dashboard usa **«Probar con el 1.º (pestaña visible)»** hasta que lea bien los 3 cursos.

/* ==========================================================================
   config.js  —  ÚNICO archivo que tienes que editar para ajustar la extensión
   Lo cargan background.js, content.js y dashboard.html.

   CÓMO ENCONTRAR LOS SELECTORES (F12):
   1) Abre la página, F12 → pestaña "Elementos" (Elements).
   2) Click en el icono de la flecha (arriba a la izquierda del panel) y haz
      click sobre el elemento (campo usuario, botón, fila de curso, etc.).
   3) En el HTML resaltado: click derecho → Copy → Copy selector.
      (Para filas/columnas conviene escribirlo a mano, ej: "table tbody tr"
       y "td:nth-child(2)").
   4) Pruébalo en la pestaña "Consola":  document.querySelectorAll('TU_SELECTOR')
      Debe devolver el número de elementos que esperas.

   NOTA: la URL /login/index.php sugiere que la plataforma es Moodle, así que
   dejé valores típicos de Moodle como punto de partida. Los de la sección
   "CAPACITACIÓN" son solo una suposición: DEBES revisarlos.
   ========================================================================== */

globalThis.ICB_CONFIG = {

  /* ───────────── 1. URLs ───────────── */
  BASE_URL: 'https://icb.hr-solutions.cl',
  LOGIN_URL: 'https://icb.hr-solutions.cl/login/index.php',

  // Opcional pero MUY recomendado una vez que lo sepas: URL directa de la
  // página de Capacitación (donde se ven los 3 cursos y sus notas).
  // Si lo dejas vacío ('') la extensión hará click en el enlace de abajo.
  CAPACITACION_URL: 'https://icb.hr-solutions.cl/local/ncdashboard/?id=1',

  /* ───────────── 2. SELECTORES CSS ───────────── */
  SELECTORS: {

    // ── LOGIN ──
    userInput:  '#username, input[name="username"]',          // ← campo usuario (RUT)
    passInput:  '#password, input[name="password"]',          // ← campo contraseña
    loginButton:'#loginbtn, button[type="submit"], input[type="submit"]', // ← botón "Acceder"
    loginError: '#loginerrormessage, .loginerrors, .login-form .alert-danger', // ← mensaje de clave incorrecta
    loggedInMarker: '.usermenu, #user-menu-toggle, a[href*="logout.php"]',     // ← algo que solo exista con sesión iniciada

    // ── ENLACE A "CAPACITACIÓN" ──
    // Si lo dejas vacío, se busca cualquier enlace/botón cuyo texto contenga
    // CAPACITACION_TEXT (sin distinguir mayúsculas ni tildes).
    capacitacionLink: '',                                     // ← ej: 'a[href*="capacitacion"]'

    // ── CURSOS / NOTAS (en la página de Capacitación) ──
    // Vacío = se detecta solo: por cada courseName se sube hasta el contenedor que también tenga courseStatus.
    courseRow:    '',
    courseName:   '.program-title',                           // ← nombre del curso (ej: "Creciendo con Clientes")
    courseStatus: '.program-info .value',                     // ← porcentaje de avance (ej: "100%")
    courseGrade:  ''                                          // ← sin nota separada: se decide por el 100%
  },

  // Texto para encontrar el enlace si capacitacionLink está vacío
  CAPACITACION_TEXT: 'Capacitación',

  /* ───────────── 3. REGLAS DE NEGOCIO ───────────── */

  // Cantidad de cursos obligatorios (denominador del progreso: 2/3, 3/3…)
  TOTAL_COURSES: 3,

  // Opcional: nombres (o parte del nombre) de los 3 cursos obligatorios.
  // Se busca por "contiene" (sin tildes ni mayúsculas) y el ORDEN debe ser el de la app web:
  // 1.º Clientes, 2.º Inducción, 3.º Manejo a la defensiva. Si falta alguno aparece como "No encontrado".
  COURSE_NAMES: ['Clientes', 'Inducción', 'Defensiva']  /* Creciendo con Clientes · Inducción Canal Tradicional · Conducción a la Defensiva */,   // orden = C, I, M de la app de postulantes

  // Cómo saber si un curso está COMPLETO. Se compara el texto del estado
  // en minúsculas y sin tildes.
  // Primero se revisa NOT_COMPLETED; si no calza, se revisa COMPLETED.
  STATUS_NOT_COMPLETED_REGEX: /(incomplet|no\s+complet|pendiente|sin\s+iniciar|no\s+iniciad|en\s+curso|en\s+progreso|no\s+aprobad|reprobad)/,
  STATUS_COMPLETED_REGEX:     /(complet|aprobad|finaliz|terminad|100\s*%)/,

  // true = si el curso tiene una nota numérica, se cuenta como completo
  // aunque el texto de estado no lo diga.
  COMPLETE_IF_HAS_GRADE: false,   // dejar en false: aquí el avance es un porcentaje

  /* ───────────── 4. TIEMPOS (milisegundos) ───────────── */
  DELAY_BETWEEN_MS: 1500,        // pausa entre un candidato y el siguiente
  PAGE_TIMEOUT_MS: 30000,        // máximo esperando que cargue una página
  WAIT_ROWS_MS: 15000,           // máximo esperando que aparezcan las filas de cursos
  CANDIDATE_TIMEOUT_MS: 120000,  // máximo total por candidato
  SETTLE_MS: 800,                // pausa extra para que termine de pintarse la página
  NO_NAV_GRACE_MS: 6000          // si tras un click no hay navegación en este tiempo, se sigue igual
};


/* ==========================================================================
   Utilidades compartidas — no necesitas tocar nada de aquí hacia abajo
   ========================================================================== */
globalThis.ICB_UTIL = {

  // Busca un RUT dentro de una línea. Acepta 18.456.789-0 / 18456789-0 / 184567890
  findRut(line) {
    const m = String(line).match(/(\d{1,2}(?:\.?\d{3}){2})\s*-?\s*([\dkK])(?![\dkK])/);
    if (!m) return null;
    const body = m[1].replace(/\./g, '');
    const dv = m[2].toUpperCase();
    return { rut: `${body}-${dv}`, body, dv, start: m.index, end: m.index + m[0].length };
  },

  // Valida el dígito verificador (módulo 11)
  dvOk(body, dv) {
    let sum = 0, mul = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += Number(body[i]) * mul;
      mul = mul === 7 ? 2 : mul + 1;
    }
    const r = 11 - (sum % 11);
    const exp = r === 11 ? '0' : r === 10 ? 'K' : String(r);
    return exp === dv;
  },

  // Usuario = RUT sin puntos y con guion. Clave = primeros 5 dígitos del RUT.
  buildCredentials(rut) {
    const m = /^(\d{7,8})-([\dK])$/.exec(String(rut));
    if (!m) return { ok: false, error: `RUT con formato inválido: ${rut}` };
    return { ok: true, usuario: `${m[1]}-${m[2]}`, password: m[1].slice(0, 5) };
  }
};

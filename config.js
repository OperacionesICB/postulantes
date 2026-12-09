/* ==========================================================================
   config.js  \u2014  \u00daNICO archivo que tienes que editar para ajustar la extensi\u00f3n
   Lo cargan background.js, content.js y dashboard.html.

   C\u00d3MO ENCONTRAR LOS SELECTORES (F12):
   1) Abre la p\u00e1gina, F12 \u2192 pesta\u00f1a "Elementos" (Elements).
   2) Click en el icono de la flecha (arriba a la izquierda del panel) y haz
      click sobre el elemento (campo usuario, bot\u00f3n, fila de curso, etc.).
   3) En el HTML resaltado: click derecho \u2192 Copy \u2192 Copy selector.
      (Para filas/columnas conviene escribirlo a mano, ej: "table tbody tr"
       y "td:nth-child(2)").
   4) Pru\u00e9balo en la pesta\u00f1a "Consola":  document.querySelectorAll('TU_SELECTOR')
      Debe devolver el n\u00famero de elementos que esperas.

   NOTA: la URL /login/index.php sugiere que la plataforma es Moodle, as\u00ed que
   dej\u00e9 valores t\u00edpicos de Moodle como punto de partida. Los de la secci\u00f3n
   "CAPACITACI\u00d3N" son solo una suposici\u00f3n: DEBES revisarlos.
   ========================================================================== */

globalThis.ICB_CONFIG = {

  /* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 1. URLs \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
  BASE_URL: 'https://icb.hr-solutions.cl',
  LOGIN_URL: 'https://icb.hr-solutions.cl/login/index.php',

  // Opcional pero MUY recomendado una vez que lo sepas: URL directa de la
  // p\u00e1gina de Capacitaci\u00f3n (donde se ven los 3 cursos y sus notas).
  // Si lo dejas vac\u00edo ('') la extensi\u00f3n har\u00e1 click en el enlace de abajo.
  CAPACITACION_URL: 'https://icb.hr-solutions.cl/local/ncdashboard/?id=1',

  /* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 2. SELECTORES CSS \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
  SELECTORS: {

    // \u2500\u2500 LOGIN \u2500\u2500
    userInput:  '#username, input[name="username"]',          // \u2190 campo usuario (RUT)
    passInput:  '#password, input[name="password"]',          // \u2190 campo contrase\u00f1a
    loginButton:'#loginbtn, button[type="submit"], input[type="submit"]', // \u2190 bot\u00f3n "Acceder"
    loginError: '#loginerrormessage, .loginerrors, .login-form .alert-danger', // \u2190 mensaje de clave incorrecta
    loggedInMarker: '.usermenu, #user-menu-toggle, a[href*="logout.php"]',     // \u2190 algo que solo exista con sesi\u00f3n iniciada

    // \u2500\u2500 ENLACE A "CAPACITACI\u00d3N" \u2500\u2500
    // Si lo dejas vac\u00edo, se busca cualquier enlace/bot\u00f3n cuyo texto contenga
    // CAPACITACION_TEXT (sin distinguir may\u00fasculas ni tildes).
    capacitacionLink: '',                                     // \u2190 ej: 'a[href*="capacitacion"]'

    // \u2500\u2500 CURSOS / NOTAS (en la p\u00e1gina de Capacitaci\u00f3n) \u2500\u2500
    // Vac\u00edo = se detecta solo: por cada courseName se sube hasta el contenedor que tambi\u00e9n tenga courseStatus.
    courseRow:    '',
    courseName:   '.program-title',                           // \u2190 nombre del curso (ej: "Creciendo con Clientes")
    courseStatus: '.program-info .value',                     // \u2190 porcentaje de avance (ej: "100%")
    courseGrade:  ''                                          // \u2190 sin nota separada: se decide por el 100%
  },

  // Texto para encontrar el enlace si capacitacionLink est\u00e1 vac\u00edo
  CAPACITACION_TEXT: 'Capacitaci\u00f3n',

  /* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 3. REGLAS DE NEGOCIO \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */

  // Cantidad de cursos obligatorios (denominador del progreso: 2/3, 3/3\u2026)
  TOTAL_COURSES: 3,

  // Opcional: nombres (o parte del nombre) de los 3 cursos obligatorios.
  // Se busca por "contiene" (sin tildes ni may\u00fasculas) y el ORDEN debe ser el de la app web:
  // 1.\u00ba Clientes, 2.\u00ba Inducci\u00f3n, 3.\u00ba Manejo a la defensiva. Si falta alguno aparece como "No encontrado".
  COURSE_NAMES: ['Clientes', 'Inducci\u00f3n', 'Defensiva']  /* Creciendo con Clientes \u00b7 Inducci\u00f3n Canal Tradicional \u00b7 Conducci\u00f3n a la Defensiva */,   // orden = C, I, M de la app de postulantes

  // C\u00f3mo saber si un curso est\u00e1 COMPLETO. Se compara el texto del estado
  // en min\u00fasculas y sin tildes.
  // Primero se revisa NOT_COMPLETED; si no calza, se revisa COMPLETED.
  STATUS_NOT_COMPLETED_REGEX: /(incomplet|no\s+complet|pendiente|sin\s+iniciar|no\s+iniciad|en\s+curso|en\s+progreso|no\s+aprobad|reprobad)/,
  STATUS_COMPLETED_REGEX:     /(complet|aprobad|finaliz|terminad|100\s*%)/,

  // true = si el curso tiene una nota num\u00e9rica, se cuenta como completo
  // aunque el texto de estado no lo diga.
  COMPLETE_IF_HAS_GRADE: false,   // dejar en false: aqu\u00ed el avance es un porcentaje

  /* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 4. TIEMPOS (milisegundos) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
  DELAY_BETWEEN_MS: 1500,        // pausa entre un candidato y el siguiente
  PAGE_TIMEOUT_MS: 30000,        // m\u00e1ximo esperando que cargue una p\u00e1gina
  WAIT_ROWS_MS: 15000,           // m\u00e1ximo esperando que aparezcan las filas de cursos
  CANDIDATE_TIMEOUT_MS: 120000,  // m\u00e1ximo total por candidato
  SETTLE_MS: 800,                // pausa extra para que termine de pintarse la p\u00e1gina
  NO_NAV_GRACE_MS: 6000          // si tras un click no hay navegaci\u00f3n en este tiempo, se sigue igual
};


/* ==========================================================================
   Utilidades compartidas \u2014 no necesitas tocar nada de aqu\u00ed hacia abajo
   ========================================================================== */
globalThis.ICB_UTIL = {

  // Busca un RUT dentro de una l\u00ednea. Acepta 18.456.789-0 / 18456789-0 / 184567890
  findRut(line) {
    const m = String(line).match(/(\d{1,2}(?:\.?\d{3}){2})\s*-?\s*([\dkK])(?![\dkK])/);
    if (!m) return null;
    const body = m[1].replace(/\./g, '');
    const dv = m[2].toUpperCase();
    return { rut: `${body}-${dv}`, body, dv, start: m.index, end: m.index + m[0].length };
  },

  // Valida el d\u00edgito verificador (m\u00f3dulo 11)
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

  // Usuario = RUT sin puntos y con guion. Clave = primeros 5 d\u00edgitos del RUT.
  buildCredentials(rut) {
    const m = /^(\d{7,8})-([\dK])$/.exec(String(rut));
    if (!m) return { ok: false, error: `RUT con formato inv\u00e1lido: ${rut}` };
    return { ok: true, usuario: `${m[1]}-${m[2]}`, password: m[1].slice(0, 5) };
  }
};

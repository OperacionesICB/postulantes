/* content.js \u2014 se inyecta desde background.js (chrome.scripting) dentro de la
   pesta\u00f1a de icb.hr-solutions.cl. Aqu\u00ed NO hay selectores: todos est\u00e1n en config.js */
(() => {
  const C = globalThis.ICB_CONFIG;
  const S = C.SELECTORS;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) =>
    String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const txt = (el) => (el ? String(el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim() : '');
  const q = (sel, root = document) => {
    if (!sel) return null;
    try { return root.querySelector(sel); } catch (_) { return null; }
  };
  const qa = (sel, root = document) => {
    if (!sel) return [];
    try { return [...root.querySelectorAll(sel)]; } catch (_) { return []; }
  };
  const visible = (el) => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));

  async function waitFor(fn, timeout, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = fn();
      if (v && (!Array.isArray(v) || v.length)) return v;
      await sleep(step);
    }
    return null;
  }

  // Escribe un valor de forma que tambi\u00e9n lo detecten frameworks (React/Vue/Angular)
  function setValue(el, value) {
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* 1) Llenar y enviar el login (el click se difiere para poder devolver el resultado antes de navegar) */
  async function login(user, pass) {
    const u = await waitFor(() => q(S.userInput), 10000);
    const p = q(S.passInput);
    if (!u || !p) {
      return {
        ok: false,
        reason: `No encontr\u00e9 el formulario de login (revisa SELECTORS.userInput / passInput). P\u00e1gina: ${document.title} \u2014 ${location.href}`
      };
    }
    u.focus();
    setValue(u, user);
    setValue(p, pass);
    const btn = q(S.loginButton);
    setTimeout(() => {
      if (btn) btn.click();
      else {
        const f = p.form || u.form;
        if (f) (f.requestSubmit ? f.requestSubmit() : f.submit());
      }
    }, 350);
    return { ok: true };
  }

  /* 2) Estado despu\u00e9s de intentar el login */
  function getLoginState() {
    const hasUser = !!q(S.userInput);
    const hasPass = !!q(S.passInput);
    const errEl = q(S.loginError);
    return {
      hasLoginForm: hasUser && hasPass,
      onlyPassword: !hasUser && !!document.querySelector('input[type="password"]'),
      errorText: errEl && visible(errEl) ? txt(errEl).slice(0, 200) : '',
      loggedInMarker: !!q(S.loggedInMarker),
      url: location.href,
      title: document.title
    };
  }

  /* 3) Localizar el enlace a Capacitaci\u00f3n. Si tiene href real, se devuelve para navegar directo;
        si no, se hace click. */
  function goCapacitacion() {
    let el = q(S.capacitacionLink);
    if (!el) {
      const needle = norm(C.CAPACITACION_TEXT || 'capacitacion');
      const cands = qa('a, button, [role="menuitem"], [role="tab"]').filter((e) =>
        norm(txt(e) || e.getAttribute('title') || e.getAttribute('aria-label')).includes(needle)
      );
      el = cands.find(visible) || cands[0] || null;
    }
    if (!el) {
      return { found: false, menu: qa('a').map((a) => txt(a)).filter(Boolean).slice(0, 40) };
    }
    const a = el.closest('a');
    const href = a && a.getAttribute('href') ? a.href : '';
    if (href && !/^javascript:/i.test(href) && href.split('#')[0] !== location.href.split('#')[0]) {
      return { found: true, href };
    }
    setTimeout(() => el.click(), 300);
    return { found: true, clicked: true };
  }

  /* 4) Extraer cursos, estados y notas */
  async function scrapeCourses() {
    // Si no hay courseRow: cada courseName sube hasta el contenedor que tiene courseStatus y un \u00fanico courseName
    const findRows = () => {
      if (S.courseRow) return qa(S.courseRow);
      const rs = [];
      for (const t of qa(S.courseName)) {
        let n = t.parentElement;
        while (n && n !== document.body) {
          if (q(S.courseStatus, n) && qa(S.courseName, n).length === 1) { rs.push(n); break; }
          n = n.parentElement;
        }
      }
      return rs;
    };
    let rows = await waitFor(findRows, C.WAIT_ROWS_MS);
    if (!rows) {
      return { ok: false, pageText: txt(document.body).slice(0, 1200), url: location.href };
    }
    await sleep(C.SETTLE_MS); // por si las notas se pintan despu\u00e9s
    rows = findRows();
    const courses = rows
      .map((r) => ({
        nombre: txt(q(S.courseName, r)) || txt(r).slice(0, 80),
        estado: S.courseStatus ? txt(q(S.courseStatus, r)) : '',
        nota: S.courseGrade ? txt(q(S.courseGrade, r)) : '',
        raw: txt(r).slice(0, 200)
      }))
      .filter((c) => c.nombre);
    return { ok: true, courses, url: location.href };
  }

  globalThis.ICB_CONTENT = { login, getLoginState, goCapacitacion, scrapeCourses };
})();

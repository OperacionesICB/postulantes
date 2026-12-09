/* background.js \u2014 service worker (Manifest V3)
   Recibe del dashboard un candidato a la vez, limpia la sesi\u00f3n del sitio,
   abre una pesta\u00f1a, inicia sesi\u00f3n, va a Capacitaci\u00f3n, extrae los cursos
   y cierra la pesta\u00f1a. La secuencia (uno tras otro) la controla dashboard.js. */

importScripts('config.js');

const CFG = globalThis.ICB_CONFIG;
const U = globalThis.ICB_UTIL;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const normTxt = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/* Click en el icono de la extensi\u00f3n \u2192 abre la p\u00e1gina de postulantes (tiene el bot\u00f3n \u00abActualizar cursos\u00bb).
   El dashboard antiguo sigue disponible para depurar en chrome-extension://<ID>/dashboard.html */
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'https://operacionesicb.github.io/postulantes/' });
});

/* Mensajes desde el dashboard */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'PROCESS_CANDIDATE') {
    processCandidate(msg.candidate, !!msg.debug)
      .then(sendResponse)
      .catch((e) => sendResponse(fail('error', e && e.message ? e.message : String(e))));
    return true; // respuesta as\u00edncrona
  }
});

/* ---------- Resultado de error est\u00e1ndar ---------- */
function fail(loginStatus, error) {
  return { loginStatus, error, courses: [], completados: 0, total: CFG.TOTAL_COURSES, scrapeOk: false };
}

/* ---------- Limpieza de sesi\u00f3n del sitio ---------- */
async function clearSession() {
  const origin = new URL(CFG.BASE_URL).origin;
  try {
    await chrome.browsingData.remove(
      { origins: [origin] },
      { cookies: true, localStorage: true, indexedDB: true, cacheStorage: true, serviceWorkers: true }
    );
  } catch (e) {
    console.warn('browsingData.remove fall\u00f3, uso solo cookies:', e);
  }
  try {
    const host = new URL(origin).hostname;
    const cookies = await chrome.cookies.getAll({ domain: host });
    await Promise.all(
      cookies.map((c) =>
        chrome.cookies.remove({
          url: `https://${c.domain.replace(/^\./, '')}${c.path}`,
          name: c.name,
          storeId: c.storeId
        })
      )
    );
  } catch (e) {
    console.warn('No se pudieron borrar cookies:', e);
  }
}

/* ---------- Utilidades de pesta\u00f1as ---------- */
async function waitComplete(tabId, timeout) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const tab = await chrome.tabs.get(tabId);
    const url = tab.url || '';
    if (url.startsWith('chrome-error://')) {
      throw new Error('No se pudo cargar la p\u00e1gina (sin conexi\u00f3n o bloqueada).');
    }
    if (tab.status === 'complete' && url && !url.startsWith('about:') && !url.startsWith('chrome://')) return tab;
    await sleep(300);
  }
  throw new Error('Tiempo agotado esperando que cargue la p\u00e1gina.');
}

/* Empezar a escuchar ANTES de la acci\u00f3n que provoca la navegaci\u00f3n.
   Resuelve cuando se vio loading \u2192 complete; o tras NO_NAV_GRACE_MS si no hubo navegaci\u00f3n. */
function waitNavigation(tabId) {
  let cancel = () => {};
  const promise = new Promise((resolve, reject) => {
    let sawLoading = false;
    let g, t;
    const done = (err) => {
      clearTimeout(g);
      clearTimeout(t);
      chrome.tabs.onUpdated.removeListener(listener);
      err ? reject(err) : resolve();
    };
    const listener = (id, info) => {
      if (id !== tabId) return;
      if (info.status === 'loading') {
        sawLoading = true;
        clearTimeout(g);
      }
      if (info.status === 'complete' && sawLoading) done();
    };
    g = setTimeout(() => { if (!sawLoading) done(); }, CFG.NO_NAV_GRACE_MS);
    t = setTimeout(() => done(new Error('Tiempo agotado durante la navegaci\u00f3n.')), CFG.PAGE_TIMEOUT_MS);
    chrome.tabs.onUpdated.addListener(listener);
    cancel = () => done();
  });
  promise.catch(() => {});
  return { promise, cancel };
}

async function navigate(tabId, url) {
  const nav = waitNavigation(tabId);
  await chrome.tabs.update(tabId, { url });
  await nav.promise;
  await waitComplete(tabId, CFG.PAGE_TIMEOUT_MS);
}

/* Inyecta config.js + content.js y llama a una funci\u00f3n de content.js */
async function runInTab(tabId, fn, args = [], retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['config.js', 'content.js'] });
      const [res] = await chrome.scripting.executeScript({
        target: { tabId },
        func: (name, a) => globalThis.ICB_CONTENT[name](...a),
        args: [fn, args]
      });
      return res ? res.result : undefined;
    } catch (e) {
      lastErr = e;
      await sleep(800);
    }
  }
  throw lastErr;
}

function withTimeout(promise, ms, msg) {
  promise.catch(() => {});
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))
  ]);
}

/* ---------- Criterios de negocio ---------- */
function judgeLogin(s) {
  if (s.errorText) return { status: 'clave_incorrecta', msg: s.errorText };
  if (s.loggedInMarker) return { status: 'ok' };
  if (s.hasLoginForm) return { status: 'clave_incorrecta', msg: 'Sigui\u00f3 en la pantalla de login sin mensaje de error.' };
  if (s.onlyPassword) return { status: 'requiere_accion', msg: 'La plataforma pide una acci\u00f3n extra (\u00bfcambio de contrase\u00f1a?).' };
  return { status: 'ok' };
}

function isCompleted(c) {
  const s = normTxt(c.estado || c.raw);
  if (CFG.STATUS_NOT_COMPLETED_REGEX.test(s)) return false;
  if (CFG.STATUS_COMPLETED_REGEX.test(s)) return true;
  if (CFG.COMPLETE_IF_HAS_GRADE && /\d/.test(c.nota || '')) return true;
  return false;
}

/* ---------- Flujo por candidato ---------- */
// Un solo candidato a la vez, aunque lo pidan el dashboard y la p\u00e1gina web al mismo tiempo
let lock = Promise.resolve();
function processCandidate(candidate, debug) {
  const run = lock.then(() => processCandidateInner(candidate, debug));
  lock = run.catch(() => {});
  return run;
}
async function processCandidateInner(candidate, debug) {
  const cred = U.buildCredentials(candidate.rut);
  if (!cred.ok) return fail('error', cred.error);

  let tabId = null;
  try {
    await clearSession();
    const tab = await chrome.tabs.create({ url: CFG.LOGIN_URL, active: !!debug });
    tabId = tab.id;
    return await withTimeout(
      runFlow(tabId, cred.usuario, cred.password),
      CFG.CANDIDATE_TIMEOUT_MS,
      'Tiempo agotado procesando al candidato.'
    );
  } catch (e) {
    return fail('error', e && e.message ? e.message : String(e));
  } finally {
    if (tabId !== null && !debug) {
      try { await chrome.tabs.remove(tabId); } catch (_) {}
      try { await clearSession(); } catch (_) {}
    }
  }
}

async function runFlow(tabId, usuario, password) {
  await waitComplete(tabId, CFG.PAGE_TIMEOUT_MS);

  /* 1) Login */
  const nav1 = waitNavigation(tabId);
  const l = await runInTab(tabId, 'login', [usuario, password], 1);
  if (!l || !l.ok) {
    nav1.cancel();
    return fail('error', (l && l.reason) || 'No se pudo operar el formulario de login.');
  }
  await nav1.promise;
  await waitComplete(tabId, CFG.PAGE_TIMEOUT_MS);
  await sleep(CFG.SETTLE_MS);

  const state = await runInTab(tabId, 'getLoginState');
  const verdict = judgeLogin(state);
  if (verdict.status !== 'ok') return fail(verdict.status, verdict.msg);

  /* 2) Ir a Capacitaci\u00f3n */
  if (CFG.CAPACITACION_URL) {
    await navigate(tabId, CFG.CAPACITACION_URL);
  } else {
    const nav2 = waitNavigation(tabId);
    const g = await runInTab(tabId, 'goCapacitacion');
    if (!g || !g.found) {
      nav2.cancel();
      const menu = g && g.menu && g.menu.length ? ` Enlaces vistos: ${g.menu.slice(0, 15).join(' | ')}` : '';
      return { ...fail('ok', `Login OK, pero no encontr\u00e9 el enlace a Capacitaci\u00f3n.${menu}`) };
    }
    if (g.href) {
      nav2.cancel();
      await navigate(tabId, g.href);
    } else {
      await nav2.promise;
      await waitComplete(tabId, CFG.PAGE_TIMEOUT_MS);
    }
  }
  await sleep(CFG.SETTLE_MS);

  /* 3) Extraer cursos */
  const sc = await runInTab(tabId, 'scrapeCourses');
  if (!sc || !sc.ok) {
    const extra = sc && sc.pageText ? ` Texto de la p\u00e1gina: \u00ab${sc.pageText}\u00bb` : '';
    return fail('ok', `Login OK, pero no encontr\u00e9 filas de cursos (revisa SELECTORS.courseRow).${extra}`);
  }

  let courses;
  let total = CFG.TOTAL_COURSES;
  if (CFG.COURSE_NAMES && CFG.COURSE_NAMES.length) {
    total = CFG.COURSE_NAMES.length;
    courses = CFG.COURSE_NAMES.map((n) => {
      const f = sc.courses.find((c) => normTxt(c.nombre).includes(normTxt(n)));
      return f ? { ...f } : { nombre: n, estado: 'No encontrado', nota: '', raw: '' };
    });
  } else {
    courses = sc.courses.map((c) => ({ ...c }));
  }
  courses.forEach((c) => { c.completo = isCompleted(c); delete c.raw; });

  const completados = Math.min(courses.filter((c) => c.completo).length, total);
  const aviso =
    !CFG.COURSE_NAMES.length && courses.length !== total
      ? `Se detectaron ${courses.length} filas y se esperaban ${total}. Revisa SELECTORS.courseRow o COURSE_NAMES.`
      : '';

  return { loginStatus: 'ok', error: '', aviso, courses, completados, total, scrapeOk: true };
}


/* ==========================================================================
   Cola disparada desde la p\u00e1gina web (bridge.js \u2192 puerto "icb-page")
   La p\u00e1gina manda [{nombre, rut}] y recibe PROGRESS / RESULT / DONE.
   ========================================================================== */
let pageRunActive = false;

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'icb-page') return;
  let cancelled = false;
  port.onDisconnect.addListener(() => { cancelled = true; });
  port.onMessage.addListener(async (msg) => {
    if (!msg) return;
    if (msg.type === 'CANCEL') { cancelled = true; return; }
    if (msg.type !== 'START') return;
    if (pageRunActive) { safePost(port, { type: 'ERROR', error: 'Ya hay una actualizaci\u00f3n en curso.' }); return; }
    pageRunActive = true;
    try { await runQueue(msg.candidatos, port, () => cancelled); }
    catch (e) { safePost(port, { type: 'ERROR', error: e && e.message ? e.message : String(e) }); }
    finally { pageRunActive = false; }
  });
});

function safePost(port, m) { try { port.postMessage(m); } catch (_) {} }

async function runQueue(cands, port, isCancelled) {
  const seen = new Set();
  const list = [];
  for (const c of Array.isArray(cands) ? cands : []) {
    const rut = String((c && c.rut) || '').toUpperCase().replace(/[.\s]/g, '');
    if (!U.buildCredentials(rut).ok || seen.has(rut)) continue;
    seen.add(rut);
    list.push({ rut, nombre: String((c && c.nombre) || '').slice(0, 120) });
    if (list.length >= 300) break;
  }
  safePost(port, { type: 'STARTED', total: list.length });
  let i = 0;
  for (const c of list) {
    if (isCancelled()) break;
    i++;
    safePost(port, { type: 'PROGRESS', i, total: list.length, rut: c.rut, nombre: c.nombre });
    const result = await processCandidate({ rut: c.rut }, false);
    await mergeIntoStorage(c, result);
    safePost(port, { type: 'RESULT', rut: c.rut, nombre: c.nombre, result });
    if (!isCancelled() && i < list.length) await sleep(CFG.DELAY_BETWEEN_MS);
  }
  safePost(port, { type: 'DONE', cancelled: isCancelled(), procesados: i, total: list.length });
}

// Deja tambi\u00e9n el resultado en el dashboard de la extensi\u00f3n
async function mergeIntoStorage(c, result) {
  const { candidatos = {} } = await chrome.storage.local.get('candidatos');
  candidatos[c.rut] = { ...(candidatos[c.rut] || {}), nombre: c.nombre || (candidatos[c.rut] || {}).nombre || '', rut: c.rut, usuario: c.rut, ...result, updatedAt: Date.now() };
  await chrome.storage.local.set({ candidatos });
}

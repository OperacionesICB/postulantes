/* dashboard.js — lógica de la página del dashboard.
   Controla la cola SECUENCIAL: manda un candidato a la vez a background.js.
   Mantén esta pestaña abierta mientras se procesa. */

const CFG = globalThis.ICB_CONFIG;
const U = globalThis.ICB_UTIL;
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let state = {};        // { [rut]: registro }
let running = false;
let stopFlag = false;

/* ---------------- Almacenamiento ---------------- */
async function load() {
  const { candidatos = {} } = await chrome.storage.local.get('candidatos');
  state = candidatos;
  // Si la página se cerró a mitad de un proceso, esos registros quedaron "colgados"
  for (const r of Object.values(state)) {
    if (r.loginStatus === 'procesando' || r.loginStatus === 'pendiente') r.loginStatus = 'interrumpido';
  }
  render();
}
const save = () => chrome.storage.local.set({ candidatos: state });

/* ---------------- Parseo de la lista pegada ---------------- */
function parseCandidates(text) {
  const valid = [];
  const seen = new Set();
  let invalid = 0, dup = 0, badDv = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const f = U.findRut(line);
    if (!f) { if (!/^nombre/i.test(line)) invalid++; continue; }
    if (seen.has(f.rut)) { dup++; continue; }
    seen.add(f.rut);
    if (!U.dvOk(f.body, f.dv)) badDv++;
    const nombre =
      (line.slice(0, f.start) + ' ' + line.slice(f.end)).replace(/[\t;,|]+/g, ' ').replace(/\s+/g, ' ').trim() || '(sin nombre)';
    valid.push({ nombre, rut: f.rut });
  }
  return { valid, invalid, dup, badDv };
}

function updateParseInfo() {
  const p = parseCandidates($('input').value);
  if (!$('input').value.trim()) { $('parseInfo').textContent = ''; return p; }
  const parts = [`${p.valid.length} candidato(s) detectado(s)`];
  if (p.invalid) parts.push(`${p.invalid} línea(s) sin RUT válido (ignoradas)`);
  if (p.dup) parts.push(`${p.dup} duplicado(s)`);
  if (p.badDv) parts.push(`⚠ ${p.badDv} con dígito verificador incorrecto (se procesan igual)`);
  $('parseInfo').textContent = parts.join(' · ');
  return p;
}

/* ---------------- Helper DOM seguro (sin innerHTML) ---------------- */
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) e.append(c);
  return e;
}

/* ---------------- Render ---------------- */
const LOGIN_LABEL = {
  ok: ['✔ Acceso OK', 'ok'],
  clave_incorrecta: ['✖ Clave incorrecta', 'bad'],
  requiere_accion: ['⚠ Requiere acción', 'warn'],
  procesando: ['⏳ Procesando…', 'warn'],
  pendiente: ['En cola', 'none'],
  interrumpido: ['Interrumpido', 'none'],
  error: ['⚠ Error', 'bad']
};

function progressBadge(r) {
  if (r.loginStatus !== 'ok' || r.scrapeOk === false || !r.total) return el('span', { class: 'badge none', text: '—' });
  const txt = r.completados === r.total ? `${r.completados}/${r.total} Completo` : `${r.completados}/${r.total}`;
  const cls = r.completados === r.total ? 'ok' : r.completados > 0 ? 'warn' : 'none';
  return el('span', { class: `badge ${cls}`, text: txt });
}

function coursesCell(r) {
  if (!r.courses || !r.courses.length) return el('span', { class: 'hint', text: '—' });
  return el(
    'ul',
    { class: 'courses' },
    r.courses.map((c) =>
      el(
        'li',
        {},
        el('span', { class: c.completo ? 'c-ok' : 'c-no', text: c.completo ? '✔ ' : '○ ' }),
        el('b', { text: c.nombre }),
        ` · ${c.estado || 's/estado'} · `,
        el('b', { text: c.nota || 's/nota' })
      )
    )
  );
}

function render() {
  const all = Object.values(state);
  const f = $('filter').value.trim().toLowerCase();
  const rows = all
    .filter((r) => !f || (r.nombre || '').toLowerCase().includes(f) || (r.rut || '').toLowerCase().includes(f))
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));

  // Resumen
  const done = all.filter((r) => r.loginStatus === 'ok' && r.scrapeOk !== false && r.total && r.completados === r.total).length;
  const mid = all.filter((r) => r.loginStatus === 'ok' && r.scrapeOk !== false && r.completados > 0 && r.completados < r.total).length;
  const zero = all.filter((r) => r.loginStatus === 'ok' && r.scrapeOk !== false && r.completados === 0).length;
  const prob = all.filter((r) => ['clave_incorrecta', 'requiere_accion', 'error'].includes(r.loginStatus) || (r.loginStatus === 'ok' && r.scrapeOk === false)).length;
  const chips = $('chips');
  chips.replaceChildren(
    el('span', { class: 'chip', text: `Total: ${all.length}` }),
    el('span', { class: 'chip ok', text: `Completos: ${done}` }),
    el('span', { class: 'chip warn', text: `En progreso: ${mid}` }),
    el('span', { class: 'chip', text: `Sin avance: ${zero}` }),
    el('span', { class: 'chip bad', text: `Con problemas: ${prob}` })
  );
  $('count').textContent = `${rows.length} de ${all.length} mostrado(s)`;

  // Tabla
  const tb = $('tbody');
  if (!rows.length) {
    tb.replaceChildren(el('tr', {}, el('td', { class: 'empty', colspan: '6', text: 'Aún no hay datos. Pega una lista y presiona «Actualizar Status».' })));
    return;
  }
  tb.replaceChildren(
    ...rows.map((r) => {
      const [lbl, cls] = LOGIN_LABEL[r.loginStatus] || [r.loginStatus || '—', 'none'];
      const loginTd = el('td', {}, el('span', { class: `badge ${cls}`, text: lbl }));
      if (r.error) loginTd.append(el('div', { class: 'note', text: r.error }));
      const progTd = el('td', {}, progressBadge(r));
      if (r.aviso) progTd.append(el('div', { class: 'note soft', text: r.aviso }));
      return el(
        'tr',
        {},
        el('td', { text: r.nombre || '' }),
        el('td', { class: 'rut', text: r.rut || '' }),
        progTd,
        el('td', {}, coursesCell(r)),
        loginTd,
        el('td', { class: 'when', text: r.updatedAt ? new Date(r.updatedAt).toLocaleString('es-CL') : '—' })
      );
    })
  );
}

function setUiRunning(on) {
  running = on;
  $('btnRun').disabled = on;
  $('btnTest').disabled = on;
  $('btnRerun').disabled = on;
  $('btnClear').disabled = on;
  $('btnStop').disabled = !on;
  $('runBox').hidden = !on && $('runBox').dataset.keep !== '1';
}

/* ---------------- Cola secuencial ---------------- */
async function run(list, debug = false) {
  if (running || !list.length) return;
  stopFlag = false;
  setUiRunning(true);
  $('runBox').dataset.keep = '';

  for (const c of list) {
    state[c.rut] = { ...(state[c.rut] || {}), nombre: c.nombre, rut: c.rut, usuario: c.rut, loginStatus: 'pendiente', error: '', aviso: '' };
  }
  await save();
  render();

  $('bar').max = list.length;
  $('bar').value = 0;

  let i = 0;
  for (const c of list) {
    if (stopFlag) break;
    i++;
    $('runText').textContent = `Procesando ${i} de ${list.length}: ${c.nombre} (${c.rut})…`;
    state[c.rut].loginStatus = 'procesando';
    render();

    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'PROCESS_CANDIDATE', candidate: { rut: c.rut }, debug });
    } catch (e) {
      res = { loginStatus: 'error', error: e && e.message ? e.message : String(e), courses: [], completados: 0, total: CFG.TOTAL_COURSES, scrapeOk: false };
    }
    if (!res) res = { loginStatus: 'error', error: 'Sin respuesta del background.', courses: [], completados: 0, total: CFG.TOTAL_COURSES, scrapeOk: false };

    state[c.rut] = { ...state[c.rut], ...res, error: res.error || '', aviso: res.aviso || '', updatedAt: Date.now() };
    await save();
    $('bar').value = i;
    render();

    if (!stopFlag && i < list.length) await sleep(CFG.DELAY_BETWEEN_MS);
  }

  // Lo que quedó sin procesar por "Detener"
  for (const c of list) {
    if (state[c.rut] && state[c.rut].loginStatus === 'pendiente') state[c.rut].loginStatus = 'interrumpido';
  }
  await save();

  $('runBox').dataset.keep = '1';
  $('runText').textContent = stopFlag
    ? `Detenido. Procesados ${i} de ${list.length}.`
    : debug
      ? 'Prueba terminada: la pestaña quedó abierta para que inspecciones con F12.'
      : `Listo: ${list.length} candidato(s) procesado(s) a las ${new Date().toLocaleTimeString('es-CL')}.`;
  setUiRunning(false);
  render();
}

/* ---------------- Exportar CSV ---------------- */
function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+@\t\r]/.test(s)) s = "'" + s; // evita que Excel lo interprete como fórmula
  return `"${s.replace(/"/g, '""')}"`;
}

function exportCsv() {
  const rows = Object.values(state).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
  if (!rows.length) return alert('No hay datos para exportar.');
  const maxC = Math.max(CFG.TOTAL_COURSES, ...rows.map((r) => (r.courses || []).length));
  const head = ['Nombre', 'RUT', 'Usuario', 'Cursos completados', 'Total cursos', 'Progreso'];
  for (let i = 1; i <= maxC; i++) head.push(`Curso ${i}`, `Estado ${i}`, `Nota ${i}`);
  head.push('Estado login', 'Detalle', 'Actualizado');

  const lines = [head.map(csvCell).join(';')];
  for (const r of rows) {
    const ok = r.loginStatus === 'ok' && r.scrapeOk !== false;
    const line = [
      r.nombre, r.rut, r.usuario || r.rut,
      ok ? r.completados : '', ok ? r.total : '',
      ok ? (r.completados === r.total ? 'Completo' : `${r.completados}/${r.total}`) : ''
    ];
    for (let i = 0; i < maxC; i++) {
      const c = (r.courses || [])[i];
      line.push(c ? c.nombre : '', c ? c.estado : '', c ? c.nota : '');
    }
    line.push((LOGIN_LABEL[r.loginStatus] || [r.loginStatus])[0].replace(/^[^\wÁÉÍÓÚáéíóúÑñ]+/, ''), [r.error, r.aviso].filter(Boolean).join(' | '), r.updatedAt ? new Date(r.updatedAt).toLocaleString('es-CL') : '');
    lines.push(line.map(csvCell).join(';'));
  }
  // BOM UTF-8 + separador ";" → Excel en español abre las columnas y tildes correctamente
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(blob);
  a.download = `capacitacion_candidatos_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------------- Eventos ---------------- */
$('input').addEventListener('input', updateParseInfo);
$('filter').addEventListener('input', render);

$('btnPaste').addEventListener('click', async () => {
  try {
    $('input').value = await navigator.clipboard.readText();
  } catch (e) {
    $('parseInfo').textContent = 'No pude leer el portapapeles. Pega con Ctrl+V dentro del cuadro de texto.';
    return;
  }
  updateParseInfo();
});

$('btnRun').addEventListener('click', () => {
  const p = updateParseInfo();
  if (!p.valid.length) { $('parseInfo').textContent = 'No hay candidatos válidos para procesar. Pega Nombre y RUT.'; return; }
  run(p.valid);
});

$('btnTest').addEventListener('click', () => {
  const p = updateParseInfo();
  if (!p.valid.length) { $('parseInfo').textContent = 'Pega al menos un candidato para probar.'; return; }
  run([p.valid[0]], true);
});

$('btnStop').addEventListener('click', () => {
  stopFlag = true;
  $('runText').textContent = 'Deteniendo… terminará el candidato actual y se detiene.';
});

$('btnRerun').addEventListener('click', () => {
  const list = Object.values(state).filter((r) => r.rut).map((r) => ({ nombre: r.nombre, rut: r.rut }));
  if (!list.length) return alert('No hay candidatos guardados.');
  run(list);
});

$('btnCsv').addEventListener('click', exportCsv);

$('btnClear').addEventListener('click', async () => {
  if (!confirm('¿Borrar TODOS los resultados guardados? Esta acción no se puede deshacer.')) return;
  state = {};
  await chrome.storage.local.remove('candidatos');
  render();
});

// Si la página web de postulantes actualizó datos mientras el dashboard está abierto
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'local' && ch.candidatos && !running) { state = ch.candidatos.newValue || {}; render(); }
});

load();

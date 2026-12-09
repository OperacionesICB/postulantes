/* bridge.js \u2014 content script que SOLO corre en https://operacionesicb.github.io/postulantes/*
   Hace de puente entre la p\u00e1gina (window.postMessage) y background.js (puerto).
   No lee la p\u00e1gina ni env\u00eda datos a ning\u00fan sitio externo. */
(() => {
  const ORIGIN = window.location.origin;
  const post = (msg) => window.postMessage({ source: 'ICB_EXT', ...msg }, ORIGIN);
  let port = null;

  post({ type: 'READY' });

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== 'ICB_PAGE') return;
    const m = ev.data;

    if (m.type === 'PING') { post({ type: 'READY' }); return; }

    if (m.type === 'CANCELAR') { if (port) port.postMessage({ type: 'CANCEL' }); return; }

    if (m.type === 'ACTUALIZAR') {
      if (port) { post({ type: 'ERROR', error: 'Ya hay una actualizaci\u00f3n en curso.' }); return; }
      try {
        port = chrome.runtime.connect({ name: 'icb-page' });
      } catch (e) {
        post({ type: 'ERROR', error: 'La extensi\u00f3n se recarg\u00f3: recarga esta p\u00e1gina (F5) e int\u00e9ntalo de nuevo.' });
        return;
      }
      port.onMessage.addListener((msg) => {
        post(msg);
        if (msg && (msg.type === 'DONE' || msg.type === 'ERROR')) {
          try { port.disconnect(); } catch (_) {}
          port = null;
        }
      });
      port.onDisconnect.addListener(() => { port = null; post({ type: 'DISCONNECTED' }); });
      port.postMessage({ type: 'START', candidatos: Array.isArray(m.candidatos) ? m.candidatos : [] });
    }
  });
})();

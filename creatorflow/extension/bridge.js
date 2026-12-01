// Pont entre le dashboard (la page) et l'extension. Le dashboard envoie des messages, l'extension répond.
// Si l'extension a été rechargée pendant que la page était ouverte, ce script est « périmé » :
// on le détecte et on prévient la page au lieu d'échouer en silence.
const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (_) { return false; } };
const tell = m => window.postMessage({ cf: m.cf, ...m }, '*');

window.addEventListener('message', e => {
  if (e.source !== window || !e.data || typeof e.data.cf !== 'string') return;
  const d = e.data;
  if (!alive()) { if (d.cf === 'run') tell({ cf: 'run-ack', ok: false, error: 'stale' }); return; }
  try {
    if (d.cf === 'ping') {
      window.postMessage({ cf: 'pong', v: 2 }, '*');
      chrome.runtime.sendMessage({ type: 'app-seen', origin: location.origin }, () => void chrome.runtime.lastError);
    }
    if (d.cf === 'run') {
      chrome.runtime.sendMessage({ type: 'run', payload: d.payload }, r => {
        const err = chrome.runtime.lastError;
        tell({ cf: 'run-ack', ok: !err && !!(r && r.ok), error: err ? err.message : (r && r.error) || '' });
      });
    }
    if (d.cf === 'tt-status') chrome.runtime.sendMessage({ type: 'tt-status' }, r => { void chrome.runtime.lastError; tell({ cf: 'tt-status-res', loggedIn: !!(r && r.loggedIn) }); });
    if (d.cf === 'tt-login') chrome.runtime.sendMessage({ type: 'tt-login' }, () => void chrome.runtime.lastError);
    if (d.cf === 'cancel') chrome.runtime.sendMessage({ type: 'cancel' }, () => void chrome.runtime.lastError);
  } catch (x) { if (d.cf === 'run') tell({ cf: 'run-ack', ok: false, error: 'stale' }); }
});

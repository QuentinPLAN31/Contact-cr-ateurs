// Pont entre le dashboard (la page) et l'extension. Le dashboard envoie des messages, l'extension répond.
window.addEventListener('message', e => {
  if (e.source !== window || !e.data || typeof e.data.cf !== 'string') return;
  const d = e.data;
  try {
    if (d.cf === 'ping') {
      window.postMessage({ cf: 'pong', v: 1 }, '*');
      chrome.runtime.sendMessage({ type: 'app-seen', origin: location.origin });
    }
    if (d.cf === 'run') chrome.runtime.sendMessage({ type: 'run', payload: d.payload });
    if (d.cf === 'cancel') chrome.runtime.sendMessage({ type: 'cancel' });
  } catch (_) { /* extension rechargée : la page doit être rafraîchie */ }
});

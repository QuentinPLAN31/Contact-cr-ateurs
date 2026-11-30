// Tourne dans la page TikTok (monde « MAIN ») : écoute les listes de vidéos que TikTok charge lui-même
// et transmet à l'extension, pour chaque vidéo : créateur, abonnés, langue détectée par TikTok, légende.
(() => {
  if (window.__cfHook) return; window.__cfHook = true;
  const buf = [];
  window.addEventListener('message', e => { if (e.source === window && e.data && e.data.cfReplay) window.postMessage({ cfItems: buf.slice(-2000) }, '*'); });
  const push = txt => {
    try {
      const j = JSON.parse(txt);
      const list = j.itemList || (Array.isArray(j.data) ? j.data.map(x => x && x.item).filter(Boolean) : []);
      const out = list.map(i => ({
        h: i.author && i.author.uniqueId,
        fol: i.authorStats && Number(i.authorStats.followerCount) || 0,
        l: String(i.textLanguage || '').toLowerCase(),
        d: String(i.desc || '').slice(0, 200),
      })).filter(x => x.h);
      if (out.length) { buf.push(...out); window.postMessage({ cfItems: out }, '*'); }
    } catch (_) {}
  };
  const of = window.fetch;
  window.fetch = async function (...a) {
    const r = await of.apply(this, a);
    try { const u = String((a[0] && a[0].url) || a[0]); if (/item_list|search\/(general|item)/.test(u)) r.clone().text().then(push).catch(() => {}); } catch (_) {}
    return r;
  };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__cfu = String(u); return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener('load', () => { try { if (/item_list|search\/(general|item)/.test(this.__cfu)) push(this.responseText); } catch (_) {} });
    return os.apply(this, arguments);
  };
})();

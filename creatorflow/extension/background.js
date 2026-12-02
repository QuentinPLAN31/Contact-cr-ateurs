// Chef d'orchestre : ouvre la fenêtre TikTok, enchaîne les hashtags, relaie les envois vers le dashboard.
const S = chrome.storage.session;
const getState = async () => (await S.get('st')).st || null;
const setState = st => S.set({ st });
const clearState = () => S.remove('st');

async function post(origin, token, body) {
  const url = origin + '/api/ext';
  const keep = (ok, status, error) => chrome.storage.local.set({ lastPost: { t: Date.now(), ok, status, error, url } }).catch(() => {});
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ token, ...body }) });
    const txt = await r.text();
    let j; try { j = JSON.parse(txt); } catch (_) { j = { error: 'Réponse inattendue (HTTP ' + r.status + ') : ' + txt.replace(/\s+/g, ' ').slice(0, 80) }; }
    if (!r.ok && !j.error) j.error = 'HTTP ' + r.status;
    await keep(!j.error, r.status, j.error || '');
    return j;
  } catch (e) { const error = 'Connexion impossible : ' + String(e.message || e); await keep(false, 0, error); return { error }; }
}
const jobUpdate = (st, patch) => post(st.payload.origin, st.payload.token, { list: [], job: { id: st.payload.job.id, ...patch } });

async function openTag(st) {
  st.beat = Date.now();
  const t = st.payload.tags[st.idx];
  const url = t.startsWith('q:') ? 'https://www.tiktok.com/search/video?q=' + encodeURIComponent(t.slice(2)) : 'https://www.tiktok.com/tag/' + encodeURIComponent(t);
  if (st.tabId != null) {
    try { await chrome.tabs.update(st.tabId, { url }); return st; } catch (_) { /* fenêtre fermée */ }
  }
  const w = await chrome.windows.create({ url, type: 'normal', state: 'maximized', focused: true });
  st.winId = w.id; st.tabId = w.tabs[0].id;
  return st;
}

const rejTxt = st => { const r = st.totals.rej; return r && r.scan !== undefined ? ` (repérés ${r.scan} · écartés : abonnés ${r.fol}, langue ${r.lang}, sujet ${r.topic})` : ''; };
async function finish(st, status, message) {
  await jobUpdate(st, { status, found: st.totals.found, added: st.totals.added, message });
  if (st.winId != null) chrome.windows.remove(st.winId).catch(() => {});
  await clearState();
}

async function handle(m, sender) {
  if (m.type === 'app-seen') { await chrome.storage.local.set({ appOrigin: m.origin }); return {}; }

  if (m.type === 'detect') return new Promise(res => chrome.i18n.detectLanguage(String(m.text || '').slice(0, 1500), r => res(r || {})));

  if (m.type === 'run') {
    const old = await getState();
    if (old && old.winId != null) chrome.windows.remove(old.winId).catch(() => {});
    let st = { payload: m.payload, idx: 0, totals: { found: 0, added: 0, kept: 0 }, seen: [], tabId: null, winId: null };
    await setState(st);
    jobUpdate(st, { status: 'running', message: 'Ouverture de TikTok…' });
    st = await openTag(st);
    await setState(st);
    return { ok: true };
  }

  if (m.type === 'cancel') {
    const st = await getState();
    if (st) { if (st.winId != null) chrome.windows.remove(st.winId).catch(() => {}); await clearState(); }
    return { ok: true };
  }

  const st = await getState();
  if (!st) return {};

  if (m.type === 'hello') {
    if (!sender.tab || sender.tab.id !== st.tabId) return {};
    const p = st.payload;
    return { job: p.job, tag: p.tags[st.idx], minF: p.minF, maxF: p.maxF, langs: p.langs, must: p.must || [], any: p.any || [], not: p.not || [], remaining: Math.max(0, p.maxResults - st.totals.kept), maxAll: p.maxResults, totals: st.totals, seen: st.seen, origin: p.origin, token: p.token, tagIndex: st.idx, tagCount: p.tags.length };
  }

  if (m.type === 'post') { st.beat = Date.now(); if (m.totals) { st.totals = m.totals; st.seen = m.seen || st.seen; } await setState(st); return post(st.payload.origin, st.payload.token, m.body); }

  if (m.type === 'tagDone') {
    st.totals = m.totals; st.seen = m.seen;
    st.idx += 1;
    if (m.cancelled) { await finish(st, 'cancelled', 'Annulé'); return {}; }
    if (m.error) { await finish(st, 'error', m.error); return {}; }
    if (st.totals.kept >= st.payload.maxResults || st.idx >= st.payload.tags.length) {
      await finish(st, 'done', `Terminé : ${st.totals.added} créateurs ajoutés.${rejTxt(st)}`);
      return {};
    }
    await setState(st); // d'abord l'état, ensuite la navigation : sinon la nouvelle page peut relire l'ancien hashtag
    st = await openTag(st); await setState(st);
    return {};
  }
  return {};
}

// Connexion TikTok : le cookie de session existe seulement si l'utilisateur est connecté.
async function ttLoggedIn() {
  const c = await chrome.cookies.get({ url: 'https://www.tiktok.com', name: 'sessionid' }).catch(() => null);
  return !!(c && c.value);
}

// Garde-fou : si un hashtag ne donne aucun signe de vie pendant 100 s (page figée, hashtag vide), on passe au suivant.
chrome.alarms.create('cf-watchdog', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== 'cf-watchdog') return;
  let st = await getState();
  if (!st || !st.beat || Date.now() - st.beat < 100000) return;
  st.idx += 1; st.beat = Date.now();
  if (st.idx >= st.payload.tags.length || st.totals.kept >= st.payload.maxResults) { await finish(st, 'done', `Terminé : ${st.totals.added} créateurs ajoutés.${rejTxt(st)}`); return; }
  jobUpdate(st, { status: 'running', message: 'Hashtag sans réponse, on passe au suivant…' });
  await setState(st);
  st = await openTag(st); await setState(st);
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m && m.type === 'tt-status') { ttLoggedIn().then(v => reply({ loggedIn: v }), () => reply({ loggedIn: false })); return true; }
  if (m && m.type === 'tt-login') {
    chrome.tabs.create({ url: 'https://www.tiktok.com/login' }).then(() => reply({ ok: true }), () => reply({ ok: false }));
    return true;
  }
  handle(m, sender).then(reply, e => reply({ error: String(e.message || e) }));
  return true;
});

// Si l'utilisateur ferme lui-même la fenêtre TikTok pendant une collecte
chrome.windows.onRemoved.addListener(async id => {
  const st = await getState();
  if (st && st.winId === id) {
    await jobUpdate(st, { status: 'cancelled', found: st.totals.found, added: st.totals.added, message: 'Fenêtre TikTok fermée : collecte arrêtée.' });
    await clearState();
  }
});

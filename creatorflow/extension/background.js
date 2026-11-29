// Chef d'orchestre : ouvre la fenêtre TikTok, enchaîne les hashtags, relaie les envois vers le dashboard.
const S = chrome.storage.session;
const getState = async () => (await S.get('st')).st || null;
const setState = st => S.set({ st });
const clearState = () => S.remove('st');

async function post(origin, token, body) {
  try {
    const r = await fetch(origin + '/api/collect', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ token, ...body }) });
    return await r.json();
  } catch (e) { return { error: String(e.message || e) }; }
}
const jobUpdate = (st, patch) => post(st.payload.origin, st.payload.token, { list: [], job: { id: st.payload.job.id, ...patch } });

async function openTag(st) {
  const url = 'https://www.tiktok.com/tag/' + encodeURIComponent(st.payload.tags[st.idx]);
  if (st.tabId != null) {
    try { await chrome.tabs.update(st.tabId, { url }); return st; } catch (_) { /* fenêtre fermée */ }
  }
  const w = await chrome.windows.create({ url, type: 'popup', width: 520, height: 780, focused: false });
  st.winId = w.id; st.tabId = w.tabs[0].id;
  return st;
}

async function finish(st, status, message) {
  await jobUpdate(st, { status, found: st.totals.found, added: st.totals.added, message });
  if (st.winId != null) chrome.windows.remove(st.winId).catch(() => {});
  await clearState();
}

async function handle(m, sender) {
  if (m.type === 'app-seen') { await chrome.storage.local.set({ appOrigin: m.origin }); return {}; }

  if (m.type === 'run') {
    const old = await getState();
    if (old && old.winId != null) chrome.windows.remove(old.winId).catch(() => {});
    let st = { payload: m.payload, idx: 0, totals: { found: 0, added: 0, kept: 0 }, seen: [], tabId: null, winId: null };
    await jobUpdate(st, { status: 'running', message: 'Ouverture de TikTok…' });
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
    if (!sender.tab || sender.tab.id !== st.tabId || !/\/tag\//.test(sender.tab.url || '')) return {};
    const p = st.payload;
    return { job: p.job, tag: p.tags[st.idx], minF: p.minF, maxF: p.maxF, langs: p.langs, remaining: Math.max(0, p.maxResults - st.totals.kept), maxAll: p.maxResults, totals: st.totals, seen: st.seen, origin: p.origin, token: p.token, tagIndex: st.idx, tagCount: p.tags.length };
  }

  if (m.type === 'post') return post(st.payload.origin, st.payload.token, m.body);

  if (m.type === 'tagDone') {
    st.totals = m.totals; st.seen = m.seen;
    st.idx += 1;
    if (m.cancelled) { await finish(st, 'cancelled', 'Annulé'); return {}; }
    if (m.error) { await finish(st, 'error', m.error); return {}; }
    if (st.totals.kept >= st.payload.maxResults || st.idx >= st.payload.tags.length) {
      await finish(st, 'done', `Terminé : ${st.totals.added} créateurs ajoutés.`);
      return {};
    }
    st = await openTag(st); await setState(st);
    return {};
  }
  return {};
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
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

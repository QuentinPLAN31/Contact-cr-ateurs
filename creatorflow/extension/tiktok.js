// Tourne dans la page TikTok : fait défiler, lit les profils, filtre, envoie au dashboard.
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let bar = null;
  const banner = txt => {
    try {
      if (!bar) {
        bar = document.createElement('div');
        bar.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;background:#12224a;color:#fff;font:600 12px/1.4 system-ui,sans-serif;padding:8px 10px;border-radius:10px;box-shadow:0 2px 12px rgba(0,0,0,.4);pointer-events:none';
        document.documentElement.appendChild(bar);
      }
      bar.textContent = 'CreatorFlow · ' + txt;
    } catch (_) {}
  };
  const send = msg => new Promise(res => { try { chrome.runtime.sendMessage(msg, r => res(r || {})); } catch (_) { res({}); } });
  const meta = new Map(); // infos fournies par TikTok lui-même : abonnés, langue des vidéos
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !Array.isArray(e.data.cfItems)) return;
    for (const it of e.data.cfItems) {
      const m = meta.get(it.h) || { fol: 0, langs: {}, desc: '', vids: [] };
      if (it.d && m.vids.length < 40 && !m.vids.includes(it.d)) m.vids.push(it.d);
      if (it.fol) m.fol = it.fol;
      if (it.l) m.langs[it.l] = (m.langs[it.l] || 0) + 1;
      m.desc = (m.desc + ' ' + (it.d || '')).slice(-600);
      meta.set(it.h, m);
    }
  });
  window.postMessage({ cfReplay: 1 }, '*'); // récupère ce que TikTok a déjà chargé avant que ce script démarre
  // Filtre de sujet (strict). Une vidéo « correspond » si elle contient TOUS les mots obligatoires, au moins un mot « angle »
  // et aucun mot exclu. Un créateur est gardé seulement si son contenu est majoritairement sur le sujet :
  //  - au moins la moitié des vidéos vues correspondent (une seule suffit si on en a vu 2 ou moins), ou
  //  - 1 vidéo correspond ET sa bio/son nom parle du sujet.
  // Une bio ou un nom contenant un mot exclu écarte le créateur.
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const topicOn = t => !!((t.must || []).length || (t.any || []).length || (t.not || []).length);
  const topicStats = (task, texts) => {
    // En recherche par mots-clés (🔎), TikTok a déjà trié par pertinence (y compris sur le son et le texte à l'écran) :
    // on ne revérifie pas les mots dans la légende, on applique seulement les mots exclus.
    const q = String(task.tag || '').startsWith('q:');
    const must = q ? [] : (task.must || []).map(norm), any = q ? [] : (task.any || []).map(norm), not = (task.not || []).map(norm);
    let good = 0, bad = 0;
    const tagCount = {};
    for (const t of texts.map(norm)) {
      for (const h of new Set((t.match(/#[a-z0-9_]+/g) || []))) tagCount[h.slice(1)] = (tagCount[h.slice(1)] || 0) + 1;
      if (not.some(w => t.includes(w))) { bad++; continue; }
      if (must.every(w => t.includes(w)) && (!any.length || any.some(w => t.includes(w)))) good++;
    }
    // Même hashtag lié au sujet dans au moins 2 vidéos du compte : signe fort que le compte traite le sujet
    const words = [...(task.must || []), ...(task.any || [])].map(norm);
    const tag2 = !q && Object.entries(tagCount).some(([h, c]) => c >= 2 && words.some(w => w.length >= 3 && h.includes(w)));
    return { good, bad, total: texts.length, tag2 };
  };
  const topicPre = (task, texts) => !topicOn(task) || (s => (s.good >= 1 && s.bad <= s.good) || (s.tag2 && s.bad < 2))(topicStats(task, texts));
  const topicFinal = (task, texts, profileText) => {
    if (!topicOn(task)) return true;
    const s = topicStats(task, texts), pt = norm(profileText);
    if (String(task.tag || '').startsWith('q:')) {
      // Recherche par mots-clés : TikTok peut mélanger des vidéos sans rapport. On exige qu'au moins un mot du sujet
      // (ou sa racine : « prono » pour pronostic/pronos) apparaisse dans une légende/hashtag ou dans la bio.
      const stems = [...(task.must || []), ...(task.any || [])].map(norm).filter(w => w.length >= 3).map(w => w.slice(0, Math.max(4, w.length - 3)));
      const hit = !stems.length || [...texts.map(norm), pt].some(t => stems.some(w => t.includes(w)));
      if ((task.not || []).map(norm).some(w => pt.includes(w))) return false;
      return hit && s.bad <= s.good;
    }
    if ((task.not || []).map(norm).some(w => pt.includes(w))) return false;
    const bioOn = (task.must || []).map(norm).every(w => pt.includes(w)) && (task.must || []).length > 0;
    // Sur une page de hashtag on ne voit souvent qu'une ou deux vidéos par créateur : on accepte donc une vidéo correspondante
    // quand on en a vu peu, et on exige la majorité seulement quand on en a vu davantage.
    return (s.good >= 1 && s.bad <= s.good && (s.total <= 2 || s.good * 2 >= s.total || bioOn)) || (s.tag2 && s.bad < 2);
  };
  const caps = new Map(); // légendes des vidéos vues, par créateur (sert à détecter la langue)
  const videoHandles = () => {
    const s = new Set();
    document.querySelectorAll('a[href*="/video/"]').forEach(a => {
      const m = (a.getAttribute('href') || '').match(/\/@([\w.]+)\/video\//);
      if (!m) return;
      s.add(m[1]);
      const box = a.closest('[data-e2e*="item"], li') || a.parentElement || a;
      const txt = [a.querySelector('img')?.alt, a.innerText, box.innerText].filter(Boolean).join(' ').slice(0, 400);
      if (txt) caps.set(m[1], ((caps.get(m[1]) || '') + ' ' + txt).slice(-900));
    });
    meta.forEach((_, h) => s.add(h));
    return s;
  };
  // Langue détectée sur le texte (bio + légendes) ; à défaut, langue déclarée sur le profil
  const detectLang = async (text, declared) => {
    const clean = text.replace(/https?:\S+|[#@]\S+|[\d_]+|[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (clean.length >= 12) {
      const r = await send({ type: 'detect', text: clean });
      const top = r && r.languages && r.languages[0];
      if (top && (r.isReliable || top.percentage >= 60)) return top.language.slice(0, 2).toLowerCase();
    }
    return declared || '';
  };

  async function profile(h) {
    const t = await (await fetch('/@' + h, { credentials: 'include' })).text();
    const m = t.match(/id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    const info = JSON.parse(m[1])['__DEFAULT_SCOPE__']['webapp.user-detail'].userInfo;
    const u = info.user, s = info.stats || info.statsV2 || {};
    return {
      nickname: u.nickname || h, bio: u.signature || '', link: (u.bioLink && u.bioLink.link) || '',
      followers: Number(s.followerCount || 0), lang: (u.language || '').toLowerCase().slice(0, 2),
    };
  }

  async function run(task) {
    const tot = { ...task.totals };
    tot.rej = { ...(tot.rej || {}), scan: 0, fol: 0, lang: 0, topic: 0, ...(tot.rej || {}) };
    const R = tot.rej;
    const seen = new Set(task.seen);
    const say = async (message, extra = {}) => { banner(message); const r = await send({ type: 'post', totals: tot, seen: [...seen], body: { list: [], job: { id: task.job.id, status: 'running', found: tot.found, added: tot.added, message, ...extra } } }); if (r && r.error) banner('⚠ envoi au dashboard impossible : ' + r.error); return r; };
    const isQ = String(task.tag).startsWith('q:');
    const label = `${isQ ? '🔎 ' + task.tag.slice(2) : '#' + task.tag} (${task.tagIndex + 1}/${task.tagCount})`;
    // Créateurs déjà enregistrés : on ne les ré-analyse pas et ils ne comptent pas dans le quota
    const kr = await send({ type: 'post', body: { known: true } });
    const known = new Set((kr && kr.known) || []);
    const isNew = h => !known.has(h.toLowerCase()) && !seen.has(h);

    await say(`${label} : chargement…`);
    await sleep(4500);

    // 1. Repérer les créateurs en faisant défiler
    let handles = videoHandles();
    if (handles.size === 0) {
      await sleep(6000); handles = videoHandles(); // laisse TikTok finir de charger
    }
    if (handles.size === 0 && /introuvable|couldn.?t find this hashtag|hashtag not found/i.test(document.body.innerText || '')) {
      await say(`${label} : hashtag introuvable sur TikTok, on passe au suivant.`);
      await sleep(1500);
      return send({ type: 'tagDone', totals: tot, seen: [...seen] });
    }
    if (handles.size === 0) {
      await say(`${label} : aucune vidéo visible. Connecte-toi à TikTok dans la fenêtre ouverte, la collecte reprendra toute seule.`);
      const end = Date.now() + 10 * 60 * 1000;
      while (Date.now() < end && handles.size === 0) { await sleep(5000); handles = videoHandles(); }
      if (handles.size === 0) return send({ type: 'tagDone', totals: tot, seen: [...seen], error: 'TikTok n’affiche aucune vidéo (connexion requise ?). Relance après t’être connecté à TikTok.' });
    }
    const fresh = () => [...handles].filter(isNew).length;
    for (let i = 0; i < 25 && fresh() < Math.max(30, task.remaining * 3); i++) {
      window.scrollTo(0, document.body.scrollHeight);
      await say(`${label} : défilement… ${fresh()} nouveaux créateurs repérés (${handles.size - fresh()} déjà en base)`);
      await sleep(1800);
      handles = videoHandles();
    }

    // 2. Analyser chaque profil
    let fails = 0, pauses = 0;
    // Quota par hashtag (le reste va aux suivants) et durée max : évite de rester des heures sur un seul hashtag
    const quota = Math.ceil((task.maxAll - tot.kept) / Math.max(1, task.tagCount - task.tagIndex));
    const stopAt = Math.min(task.maxAll, tot.kept + quota), t0 = Date.now();
    for (const h of handles) {
      if (tot.kept >= stopAt || Date.now() - t0 > 6 * 60 * 1000) break;
      if (!isNew(h)) continue;
      seen.add(h); R.scan++;
      // Pré-tri avec les données de TikTok : abonnés et langue des vidéos, sans ouvrir le profil
      const mt = meta.get(h);
      let vlang = '';
      if (mt) {
        if (mt.fol && (mt.fol < task.minF || (task.maxF && mt.fol > task.maxF))) { R.fol++; continue; }
        const top = Object.entries(mt.langs).filter(([k]) => k && k !== 'un').sort((a, b) => b[1] - a[1])[0];
        if (top) vlang = top[0].slice(0, 2);
        if (task.langs.length && vlang && !task.langs.includes(vlang)) { R.lang++; continue; }
      }
      const vtexts = mt && mt.vids.length ? mt.vids : [caps.get(h) || ''];
      if (!topicPre(task, vtexts)) { R.topic++; continue; }
      let p;
      try { p = await profile(h); fails = 0; } catch (_) {
        fails++;
        if (fails >= 6) {
          pauses++;
          if (pauses > 3) return send({ type: 'tagDone', totals: tot, seen: [...seen], error: 'TikTok bloque la lecture des profils (vérification demandée ?). Ouvre la fenêtre TikTok, résous la vérification puis relance.' });
          await say(`${label} : TikTok ralentit. Si une vérification apparaît dans la fenêtre, résous-la. Pause de 30 s…`);
          await sleep(30000); fails = 0;
        }
        continue;
      }
      tot.found++;
      const okF = p.followers >= task.minF && (!task.maxF || p.followers <= task.maxF);
      const lang = vlang || await detectLang([p.nickname, p.bio, caps.get(h) || '', (mt && mt.desc) || ''].join(' '), p.lang);
      const okL = !task.langs.length || (lang && task.langs.includes(lang));
      const okT = topicFinal(task, vtexts, (p.nickname || '') + ' ' + (p.bio || ''));
      if (!okF) R.fol++; else if (!okL) R.lang++; else if (!okT) R.topic++;
      if (okF && okL && okT) {
        tot.kept++;
        const email = (p.bio.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [''])[0];
        known.add(h.toLowerCase());
        const r = await send({ type: 'post', totals: tot, seen: [...seen], body: { list: [{ name: p.nickname, platform: 'tiktok', url: 'https://www.tiktok.com/@' + h, niche: String(task.tag).replace(/^q:/, ''), audience: p.followers, website: p.link, email, notes: ((lang ? '[' + lang + '] ' : '') + p.bio).slice(0, 300) }], job: { id: task.job.id, status: 'running', found: tot.found, added: tot.added, message: `${label} : ${tot.kept} retenus` } } });
        if (r && r.added) tot.added += r.added;
        if (r && r.cancelled) return send({ type: 'tagDone', totals: tot, seen: [...seen], cancelled: true });
        if (tot.kept >= stopAt) break;
      }
      if (tot.found % 4 === 0) await say(`${label} : analyse ${tot.found} · retenus ${tot.kept}`);
      await sleep(700 + Math.random() * 900);
    }
    return send({ type: 'tagDone', totals: tot, seen: [...seen] });
  }

  (async () => {
    let task = null;
    for (let i = 0; i < 25 && !(task && task.job); i++) {
      task = await send({ type: 'hello' });
      // La page affichée doit correspondre au hashtag demandé ; sinon l'état n'est pas encore à jour, on redemande
      const cur = decodeURIComponent((location.pathname.match(/\/tag\/([^/]+)/) || [])[1] || '').toLowerCase();
      if (task && task.job && cur && task.tag && cur !== String(task.tag).toLowerCase() && i < 10) { task = null; await sleep(600); continue; }
      if (task && task.job) break;
      if (i === 0) await sleep(800); else await sleep(1500);
    }
    if (!task || !task.job) return;
    await run(task);
  })();
})();

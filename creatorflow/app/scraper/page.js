'use client';
import { useEffect, useState, useCallback, useRef } from 'react';

const STATUS = { pending: 'En attente', running: 'En cours', done: 'Terminée', error: 'Erreur', cancelled: 'Annulée' };
const LANGS = [['fr', 'Français'], ['en', 'Anglais'], ['de', 'Allemand'], ['es', 'Espagnol'], ['it', 'Italien'], ['pt', 'Portugais'], ['nl', 'Néerlandais']];
const splitKw = q => [...new Set(String(q).split(/[\n,]+/).map(s => s.trim().replace(/^#/, '')).filter(Boolean))];

export default function Collecte() {
  const [jobs, setJobs] = useState([]);
  const [err, setErr] = useState('');
  const [ext, setExt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tt, setTt] = useState(null); // null = inconnu, true/false = connecté à TikTok
  const lastJob = useRef(null);
  const [f, setF] = useState({ platform: 'tiktok', query: '', min_followers: 5000, max_followers: 200000, langs: ['fr', 'en'], max_results: 30, mode: 'hashtags', must: '', any: '', not: '' });

  const load = useCallback(async () => {
    const r = await (await fetch('/api/jobs')).json();
    if (r.error) setErr(r.error); else { setErr(''); setJobs(r.jobs); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);

  // L'extension répond « pong » quand elle est installée
  useEffect(() => {
    const on = e => {
      if (e.source !== window || !e.data) return;
      if (e.data.cf === 'pong') setExt(true);
      if (e.data.cf === 'tt-status-res') setTt(!!e.data.loggedIn);
      if (e.data.cf === 'run-ack' && !e.data.ok) {
        setErr(e.data.error === 'stale'
          ? 'L’extension a été rechargée : rafraîchis cette page (F5) puis relance la collecte.'
          : 'L’extension n’a pas démarré la collecte (' + (e.data.error || 'pas de réponse') + '). Rafraîchis la page (F5) et réessaie.');
        const id = lastJob.current;
        if (id) fetch('/api/jobs', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: 'cancelled' }) }).then(load);
      }
    };
    window.addEventListener('message', on);
    const ping = () => window.postMessage({ cf: 'ping' }, '*');
    const ping2 = () => { ping(); window.postMessage({ cf: 'tt-status' }, '*'); };
    ping2(); const t = setInterval(ping2, 2000);
    return () => { window.removeEventListener('message', on); clearInterval(t); };
  }, []);

  const launch = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (tt === false) throw new Error('Connecte-toi d’abord à TikTok (bouton ci-dessus).');
      let tags = splitKw(f.query);
      const topic = f.mode === 'topic';
      // En mode sujet, les hashtags sont déduits des mots saisis si tu n'en mets pas
      if (topic && !tags.length) {
        // Recherche par mots-clés TikTok (ex. « tennis pronostic ») : renvoie directement des vidéos sur le sujet
        const m = splitKw(f.must).join(' '), a = splitKw(f.any);
        tags = (a.length ? a.map(y => 'q:' + (m + ' ' + y).trim()) : m ? ['q:' + m] : []).slice(0, 8);
        if (!tags.length) throw new Error('Remplis au moins le sujet obligatoire ou l’angle.');
      }
      if (!tags.length) throw new Error('Ajoute au moins un hashtag ou mot-clé.');
      const info = await (await fetch('/api/collect-info')).json();
      if (!info.token) throw new Error(info.error || 'Jeton indisponible');
      const r = await (await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, query: tags.join('\n') }) })).json();
      if (r.error) throw new Error(r.error);
      lastJob.current = r.id;
      window.postMessage({ cf: 'run', payload: {
        job: { id: r.id }, tags, minF: parseInt(f.min_followers, 10) || 0, maxF: parseInt(f.max_followers, 10) || 0,
        must: f.mode === 'topic' ? splitKw(f.must) : [], any: f.mode === 'topic' ? splitKw(f.any) : [], not: f.mode === 'topic' ? splitKw(f.not) : [],
        langs: f.langs, maxResults: Math.min(parseInt(f.max_results, 10) || 30, 300),
        origin: location.origin, token: info.token,
      } }, '*');
      setF({ ...f, query: '' }); load();
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const cancel = async id => {
    await fetch('/api/jobs', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: 'cancelled' }) });
    window.postMessage({ cf: 'cancel' }, '*'); load();
  };

  return (
    <>
      <h1>Collecte</h1>
      <p className="muted">Trouve des créateurs TikTok par hashtag. Tu lances tout d’ici : l’extension s’occupe du reste et les créateurs arrivent dans ta liste.</p>
      {err && <div className="msg err">{err}</div>}

      {ext ? (
        <div className="msg"><span className="okc">● Extension prête</span> <span className="muted">— tu peux lancer une collecte ci-dessous.</span></div>
      ) : (
        <div className="card">
          <h2>1. Installe l’extension (une seule fois)</h2>
          <ol className="muted" style={{ lineHeight: 1.9 }}>
            <li><a href="/creatorflow-extension.zip" download style={{ color: 'inherit', fontWeight: 700 }}>Télécharge l’extension</a>, puis clic droit sur le fichier → <b>Extraire tout</b>.</li>
            <li>Dans Chrome, tape <code>chrome://extensions</code> dans la barre d’adresse et active <b>Mode développeur</b> (en haut à droite).</li>
            <li>Clique sur <b>Charger l’extension non empaquetée</b> et choisis le dossier extrait (celui qui contient <code>manifest.json</code>).</li>
            <li>Reviens ici et rafraîchis la page (<code>F5</code>) : « Extension prête » doit apparaître.</li>
          </ol>
        </div>
      )}

      {ext && (tt !== true ? (
        <div className="card" style={{ borderColor: 'var(--accent, #ff6b5b)' }}>
          <h2>Connexion à TikTok</h2>
          <p className="muted" style={{ marginTop: 0 }}>TikTok n’affiche les hashtags qu’aux comptes connectés. Clique ci-dessous et connecte-toi (un compte quelconque suffit). Le plus fiable : « Utiliser un code QR » (à scanner avec l’appli TikTok) ou « Téléphone / e-mail », plutôt que Google. Cette page détecte la connexion toute seule.{tt === null && ' Statut inconnu : recharge l’extension (⟳ dans chrome://extensions) pour activer la détection.'}</p>
          {tt === null
            ? <a className="btn" href="https://www.tiktok.com/login" target="_blank" rel="noreferrer">Me connecter à TikTok</a>
            : <button type="button" className="btn" onClick={() => window.postMessage({ cf: 'tt-login' }, '*')}>Me connecter à TikTok</button>}
        </div>
      ) : tt === true ? (
        <div className="msg"><span className="okc">● TikTok connecté</span> <span className="muted">— tu es prêt à collecter.</span></div>
      ) : null)}

      <form className="card" onSubmit={launch}>
        <h2>{ext ? 'Nouvelle collecte' : '2. Nouvelle collecte'}</h2>
        <div className="row">
          <div style={{ flex: '0 0 190px' }}><label>Réseau</label>
            <select value={f.platform} onChange={e => setF({ ...f, platform: e.target.value })}><option value="tiktok">TikTok</option><option value="instagram" disabled>Instagram (bientôt)</option></select></div>
          <div><label>Hashtags (un par ligne ou séparés par des virgules){f.mode === 'topic' && <span className="muted"> — facultatif en mode sujet</span>}</label><textarea style={{ minHeight: 70 }} placeholder={'notion\nproductivité\nia outils'} value={f.query} onChange={e => setF({ ...f, query: e.target.value })} /></div>
        </div>
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['hashtags', 'Par hashtags (simple)'], ['topic', 'Par sujet (filtré)']].map(([k, l]) => (
            <button type="button" key={k} className="btn sm" style={{ opacity: f.mode === k ? 1 : 0.45 }} onClick={() => setF({ ...f, mode: k })}>{l}</button>
          ))}
        </div>
        {f.mode === 'hashtags' && <p className="muted" style={{ margin: '6px 0 0' }}>On garde les créateurs des vidéos trouvées sous ces hashtags, sans vérifier le sujet.</p>}
        {f.mode === 'topic' && <><div className="row" style={{ marginTop: 10 }}>
          <div><label>Sujet obligatoire <span className="muted">(tous ces mots dans la vidéo)</span></label><input placeholder="tennis" value={f.must} onChange={e => setF({ ...f, must: e.target.value })} /></div>
          <div><label>Angle <span className="muted">(au moins un)</span></label><input placeholder="pronostic, prédiction, paris" value={f.any} onChange={e => setF({ ...f, any: e.target.value })} /></div>
          <div><label>Exclure</label><input placeholder="foot, astrologie, voyance" value={f.not} onChange={e => setF({ ...f, not: e.target.value })} /></div>
        </div>
        <p className="muted" style={{ margin: '4px 0 0' }}>Les hashtags servent à trouver des vidéos ; ces trois champs gardent seulement les créateurs dont les vidéos parlent vraiment du sujet (légende et hashtags).</p></>}
        <div className="row" style={{ marginTop: 10 }}>
          <div><label>Abonnés min</label><input type="number" value={f.min_followers} onChange={e => setF({ ...f, min_followers: e.target.value })} /></div>
          <div><label>Abonnés max (0 = sans limite)</label><input type="number" value={f.max_followers} onChange={e => setF({ ...f, max_followers: e.target.value })} /></div>
          <div><label>Créateurs max</label><input type="number" value={f.max_results} onChange={e => setF({ ...f, max_results: e.target.value })} /></div>
          <div className="fit"><button className="btn" disabled={!ext || busy || tt === false}>{busy ? '…' : 'Lancer'}</button></div>
        </div>
        <div style={{ marginTop: 12 }}>
          <label>Langue des créateurs <span className="muted">(détectée sur la bio et les vidéos)</span></label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn sm" style={{ opacity: f.langs.length === 0 ? 1 : 0.45 }} onClick={() => setF({ ...f, langs: [] })}>Toutes</button>
            {LANGS.map(([c, n]) => {
              const on = f.langs.includes(c);
              return <button type="button" key={c} className="btn sm" style={{ opacity: on ? 1 : 0.45 }}
                onClick={() => setF({ ...f, langs: on ? f.langs.filter(x => x !== c) : [...f.langs, c] })}>{on ? '✓ ' : ''}{n}</button>;
            })}
          </div>
        </div>
        <p className="muted" style={{ marginBottom: 0, marginTop: 12 }}>Une fenêtre TikTok s’ouvre en grand et se ferme toute seule à la fin. Laisse-la au premier plan pendant la collecte (cachée, Chrome la ralentit), puis reviens ici.</p>
      </form>

      <div className="card">
        <h2>Tâches</h2>
        {jobs.length === 0 ? <p className="muted">Aucune tâche pour l’instant.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>#</th><th>Recherche</th><th>Statut</th><th>Analysés</th><th>Ajoutés</th><th>Détail</th><th></th></tr></thead>
            <tbody>{jobs.map(j => (
              <tr key={j.id}>
                <td>{j.id}</td><td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{j.query.replace(/\n/g, ', ')}</td>
                <td><span className="tag">{STATUS[j.status] || j.status}</span></td><td>{j.found}</td><td>{j.added}</td>
                <td className="muted" style={{ maxWidth: 320 }}>{j.message || ''}</td>
                <td>{['pending', 'running'].includes(j.status) && <button className="btn danger sm" onClick={() => cancel(j.id)}>Annuler</button>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}

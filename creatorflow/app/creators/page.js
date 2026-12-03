'use client';
import { useEffect, useState, useCallback } from 'react';
import { PLATFORMS, LABELS, DISCOVER } from '@/lib/platforms';
import { sendInBatches } from '@/lib/batch';
import DmModal from '@/components/DmModal';

const post = (url, body, method = 'POST') => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

export default function Creators() {
  const [list, setList] = useState([]);
  const [sel, setSel] = useState(new Set());
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', url: '', niche: '', audience: '', platform: 'youtube' });
  const [dp, setDp] = useState('youtube');
  const [pf, setPf] = useState('all');
  const [dm, setDm] = useState(null);
  const [csv, setCsv] = useState('');
  const [view, setView] = useState('all'); // all | theme | date | job
  const [closed, setClosed] = useState(new Set());

  const load = useCallback(async () => { const a = await (await fetch('/api/creators')).json(); if (Array.isArray(a)) setList(a); else setMsg(a.error || 'Erreur'); }, []);
  useEffect(() => { load(); }, [load]);

  const search = async () => {
    setBusy(true); setMsg('Recherche…');
    const r = await (await fetch('/api/discover?platform=' + dp + '&q=' + encodeURIComponent(q))).json();
    if (r.error) setMsg(r.error); else { setRes(r.items); setMsg(`${r.items.length} chaînes trouvées.`); }
    setBusy(false);
  };
  const addOne = async c => { await post('/api/creators', c); setRes(res.map(x => x.url === c.url ? { ...x, added: true } : x)); load(); };
  const addAll = async () => {
    const items = res.filter(c => !c.added); const r = await post('/api/creators', { items });
    setRes(res.map(x => ({ ...x, added: true }))); setMsg(`${r.added} ajoutés, ${r.skipped} ignorés.`); load();
  };
  const addForm = async e => {
    e.preventDefault(); const r = await post('/api/creators', form);
    setMsg(r.added ? 'Créateur ajouté.' : 'Déjà présent ou nom manquant.');
    setForm({ name: '', email: '', url: '', niche: '', audience: '', platform: form.platform }); load();
  };
  const importCsv = async () => {
    const r = await post('/api/import', { csv }); setMsg(`Import : ${r.added} ajoutés, ${r.skipped} ignorés.`); setCsv(''); load();
  };
  const onFile = e => { const f = e.target.files[0]; if (f) f.text().then(setCsv); };
  const patch = async (id, f) => { await post('/api/creators', { id, ...f }, 'PATCH'); load(); };
  const del = async id => { if (confirm('Supprimer ce créateur ?')) { await fetch('/api/creators?id=' + id, { method: 'DELETE' }); load(); } };
  const findOne = async c => {
    setMsg(`Recherche de l’email de ${c.name}…`);
    const r = await (await fetch('/api/findemail?id=' + c.id)).json();
    setMsg(r.error ? `${c.name} : ${r.error}` : r.best ? `${c.name} : ${r.best} trouvé et enregistré.` : `${c.name} : aucun email visible sur ce site.`);
    load(); return !!r.best;
  };
  const findAll = async () => {
    const todo = list.filter(c => c.website && !c.email); let ok = 0;
    setBusy(true);
    for (let i = 0; i < todo.length; i++) { setMsg(`Recherche des emails (${i + 1}/${todo.length})…`); if (await findOne(todo[i])) ok++; }
    setMsg(`Recherche terminée : ${ok} email(s) trouvé(s) sur ${todo.length} site(s) visité(s).`); setBusy(false); load();
  };
  const toggle = id => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  const sendSelected = async () => {
    const ids = [...sel]; if (!ids.length) return;
    if (!confirm(`Envoyer l’email d’étape 1 à ${ids.length} créateur(s) ?`)) return;
    setBusy(true);
    const r = await sendInBatches(ids, 1, (t, done, total) => setMsg(`Envoi en cours (${done}/${total}), ne ferme pas la page…`));
    setMsg(`${r.sent} envoyés, ${r.failed} échecs${r.blocked ? ', plafond quotidien atteint (le reste est reporté)' : ''}.${r.errors[0] ? ' ' + r.errors[0] : ''}`);
    setSel(new Set()); setBusy(false); load();
  };

  const shown = list.filter(c => pf === 'all' || c.platform === pf);
  const fmtDay = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const groups = (() => {
    const m = new Map();
    for (const c of shown) {
      let key, title, order;
      if (view === 'theme') { key = (c.theme || '').trim() || '—'; title = key === '—' ? 'Sans thème' : key; order = key === '—' ? -1 : 0; }
      else if (view === 'date') { const day = (c.created_at || '').slice(0, 10); key = day; title = day ? fmtDay(day) : 'Date inconnue'; order = 0; }
      else { key = c.job_id ? 'j' + c.job_id : '—'; title = c.job_id ? `Collecte n°${c.job_id}${c.theme ? ' · ' + c.theme : ''} · ${fmtDay(c.created_at)}` : 'Ajouts manuels et imports'; order = c.job_id ? 0 : -1; }
      if (!m.has(key)) m.set(key, { key, title, order, items: [], last: 0 });
      const g = m.get(key); g.items.push(c); g.last = Math.max(g.last, c.id);
    }
    return [...m.values()].sort((a, b) => (b.order - a.order) || (b.last - a.last));
  })();
  const table = rows => (
    <div className="scroll"><table>
      <thead><tr><th></th><th>Nom</th><th>Réseau</th><th>Email</th><th>Site / lien de bio</th><th>Niche</th><th>Abonnés</th><th>Statut</th><th></th></tr></thead>
      <tbody>{rows.map(c => (
            <tr key={c.id}>
              <td><input type="checkbox" style={{ width: 'auto' }} disabled={!c.email || c.step > 0} checked={sel.has(c.id)} onChange={() => toggle(c.id)} /></td>
              <td>{c.url ? <a href={c.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{c.name}</a> : c.name}</td>
              <td>{LABELS[c.platform] || c.platform}</td>
              <td style={{ minWidth: 200 }}><input defaultValue={c.email || ''} placeholder="ajouter l’email" onBlur={e => e.target.value !== (c.email || '') && patch(c.id, { email: e.target.value })} /></td>
              <td style={{ minWidth: 170 }}><input defaultValue={c.website || ''} placeholder="lien de bio" onBlur={e => e.target.value !== (c.website || '') && patch(c.id, { website: e.target.value })} /></td>
              <td>{c.niche || '—'}</td>
              <td>{c.audience ? c.audience.toLocaleString('fr-FR') : '—'}</td>
              <td><span className="tag">{c.status}{c.step ? ` · ${c.step}` : ''}</span></td>
              <td style={{ whiteSpace: 'nowrap' }}>{c.website && !c.email && <button className="btn ghost sm" disabled={busy} onClick={() => findOne(c)}>Email</button>} {c.step < 3 && <button className="btn ghost sm" onClick={() => setDm({ id: c.id, name: c.name, step: c.step + 1 })}>DM</button>} <button className="btn danger sm" onClick={() => del(c.id)}>Suppr.</button></td>
            </tr>))}</tbody>
    </table></div>
  );

  return (
    <>
      <h1>Créateurs</h1>
      <p className="muted">Découvre, importe et contacte tes créateurs.</p>
      {msg && <div className="msg">{msg}</div>}

      <div className="card">
        <h2>Découvrir des créateurs</h2>
        <p className="muted" style={{ marginTop: 0 }}>Pour <b>TikTok</b>, va dans l’onglet <a href="/scraper" style={{ color: 'inherit', fontWeight: 700 }}>Collecte</a> : la recherche se lance depuis là avec l’extension. Ici : YouTube.</p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>{DISCOVER.map(p => <button key={p} className={'btn sm' + (dp === p ? '' : ' ghost')} onClick={() => { setDp(p); setRes([]); }}>{LABELS[p]}</button>)}</div>
        <div className="row">
          <div><label>Mot-clé ou hashtag (ex : notion, productivité)</label><input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} /></div>
          <div className="fit"><button className="btn" disabled={busy || !q} onClick={search}>Rechercher</button></div>
          {res.some(c => !c.added) && <div className="fit"><button className="btn ghost" onClick={addAll}>Tout ajouter</button></div>}
        </div>
        {res.length > 0 && (
          <div className="scroll"><table style={{ marginTop: 14 }}>
            <thead><tr><th>Chaîne</th><th>Abonnés</th><th>Email (description)</th><th></th></tr></thead>
            <tbody>{res.map(c => (
              <tr key={c.url}>
                <td><a href={c.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{c.name}</a></td>
                <td>{c.audience ? c.audience.toLocaleString('fr-FR') : '—'}</td>
                <td>{c.email || <span className="muted">à chercher sur la page À propos</span>}</td>
                <td>{c.added ? <span className="tag">ajouté</span> : <button className="btn sm" onClick={() => addOne(c)}>Ajouter</button>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>

      <div className="grid2">
        <form className="card" onSubmit={addForm}>
          <h2>Ajout manuel</h2>
          <div className="row"><div><label>Plateforme</label><select value={form.platform} onChange={e => setForm({ ...form, platform: e.target.value })}>{PLATFORMS.map(p => <option key={p} value={p}>{LABELS[p]}</option>)}</select></div><div><label>Nom / chaîne *</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></div><div><label>Email</label><input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div></div>
          <div className="row" style={{ marginTop: 10 }}><div><label>Lien</label><input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} /></div><div><label>Niche</label><input value={form.niche} onChange={e => setForm({ ...form, niche: e.target.value })} /></div><div><label>Abonnés</label><input type="number" value={form.audience} onChange={e => setForm({ ...form, audience: e.target.value })} /></div></div>
          <div style={{ marginTop: 12 }}><button className="btn">Ajouter</button></div>
        </form>
        <div className="card">
          <h2>Import CSV</h2>
          <p className="muted" style={{ marginTop: 0 }}>Colonnes : name, email, url, niche, audience, platform (youtube, tiktok, instagram, linkedin, x…)</p>
          <input type="file" accept=".csv,text/csv" onChange={onFile} />
          <textarea style={{ marginTop: 10, minHeight: 80 }} placeholder="…ou colle ton CSV ici" value={csv} onChange={e => setCsv(e.target.value)} />
          <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn" disabled={!csv} onClick={importCsv}>Importer</button><a className="btn ghost" href="/api/export">Télécharger une sauvegarde (CSV)</a></div>
          <p className="muted" style={{ marginBottom: 0 }}>Une sauvegarde est aussi envoyée chaque jour par email à ton adresse Gmail d’envoi.</p>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0, flex: '1 1 auto' }}>Ma liste ({list.length})</h2>
          <div className="fit" style={{ width: 170 }}><select value={pf} onChange={e => setPf(e.target.value)}><option value="all">Toutes plateformes</option>{PLATFORMS.map(p => <option key={p} value={p}>{LABELS[p]}</option>)}</select></div>
          {list.some(c => c.website && !c.email) && <div className="fit"><button className="btn ghost" disabled={busy} onClick={findAll}>Trouver les emails manquants ({list.filter(c => c.website && !c.email).length})</button></div>}
          <div className="fit"><button className="btn" disabled={busy || !sel.size} onClick={sendSelected}>Envoyer l’étape 1 ({sel.size})</button></div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
          {[['all', 'Tous'], ['theme', 'Par thème'], ['date', 'Par date'], ['job', 'Par collecte']].map(([k, l]) => (
            <button key={k} className="btn sm" style={{ opacity: view === k ? 1 : 0.45 }} onClick={() => { setView(k); setClosed(new Set()); }}>{l}</button>
          ))}
          {view !== 'all' && <>
            <button className="btn ghost sm" onClick={() => setClosed(new Set(groups.map(g => g.key)))}>Tout réduire</button>
            <button className="btn ghost sm" onClick={() => setClosed(new Set())}>Tout déplier</button>
          </>}
        </div>
        {view === 'all' ? table(shown) : groups.map(g => {
          const open = !closed.has(g.key), ids = g.items.filter(c => c.email && !c.step).map(c => c.id), all = ids.length > 0 && ids.every(i => sel.has(i));
          return (
            <div key={g.key} style={{ marginBottom: 10, border: '1px solid var(--line, #e6e1d8)', borderRadius: 12, overflow: 'hidden' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 14px', cursor: 'pointer', background: 'rgba(0,0,0,0.03)' }} onClick={() => { const n = new Set(closed); n.has(g.key) ? n.delete(g.key) : n.add(g.key); setClosed(n); }}>
                <span style={{ width: 14 }}>{open ? '▾' : '▸'}</span>
                <b style={{ flex: '1 1 auto' }}>{g.title}</b>
                <span className="muted">{g.items.length} créateur{g.items.length > 1 ? 's' : ''}</span>
                {ids.length > 0 && <button className="btn ghost sm" onClick={e => { e.stopPropagation(); const n = new Set(sel); ids.forEach(i => all ? n.delete(i) : n.add(i)); setSel(n); }}>{all ? 'Désélectionner' : 'Sélectionner'}</button>}
              </div>
              {open && <div style={{ padding: '0 8px 8px' }}>{table(g.items)}</div>}
            </div>
          );
        })}
      </div>
      {dm && <DmModal creator={dm} step={dm.step} onClose={() => setDm(null)} onDone={load} />}
    </>
  );
}

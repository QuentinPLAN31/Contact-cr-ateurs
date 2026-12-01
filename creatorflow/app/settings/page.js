'use client';
import { useEffect, useState } from 'react';

const BASE = [
  ['sender_name', 'Ton nom (expéditeur)'],
  ['product_name', 'Nom de ton produit'],
  ['product_url', 'Lien du produit'],
  ['daily_cap', 'Plafond d’emails par jour'],
  ['footer', 'Mention de désinscription (bas des emails)'],
];
export default function Settings() {
  const [s, setS] = useState({});
  const [hasPw, setHasPw] = useState(false);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [dbError, setDbError] = useState('');
  useEffect(() => { fetch('/api/settings').then(r => r.json()).then(r => { setS(r.settings || {}); setHasPw(!!r.hasGmailPassword); setDbError(r.error || ''); }); }, []);
  const save = async e => {
    e.preventDefault();
    await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...s, gmail_app_password: pw }) });
    if (pw) { setHasPw(true); setPw(''); }
    setMsg('Réglages enregistrés.');
  };
  const set = (k, v) => setS({ ...s, [k]: v });
  return (
    <>
      <h1>Réglages</h1>
      {msg && <div className="msg">{msg}</div>}
      {dbError && <div className="msg err">Base de données : {dbError}</div>}
      <form onSubmit={save}>
        <div className="card">
          <h2>Général</h2>
          <div className="grid2">{BASE.map(([k, l]) => <div key={k}><label>{l}</label><input value={s[k] || ''} onChange={e => set(k, e.target.value)} /></div>)}</div>
        </div>
        <div className="card">
          <h2>Envoi des emails (Gmail)</h2>
          <p className="muted" style={{ marginTop: 0 }}>Tes messages partent depuis ta propre adresse Gmail. Dans ton compte Google : Sécurité, validation en 2 étapes, puis « Mots de passe des applications ». Le mot de passe est stocké chiffré.</p>
          <div className="grid2">
            <div><label>Adresse Gmail d’envoi</label><input type="email" value={s.gmail_user || ''} onChange={e => set('gmail_user', e.target.value)} /></div>
            <div><label>Mot de passe d’application</label><input type="password" value={pw} placeholder={hasPw ? '•••••••• (enregistré, laisse vide pour le garder)' : ''} onChange={e => setPw(e.target.value)} autoComplete="new-password" /></div>
          </div>
        </div>
        <button className="btn">Enregistrer</button>
      </form>
    </>
  );
}

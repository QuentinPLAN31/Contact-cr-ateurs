'use client';
import { useState } from 'react';

export default function Login() {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [needCode, setNeedCode] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode, email, password: pw, code }) });
      const j = await r.json();
      if (r.ok) window.location.href = '/';
      else { setErr(j.error || 'Erreur'); if (j.needCode) setNeedCode(true); }
    } catch (_) { setErr('Connexion impossible, réessaie.'); }
    setBusy(false);
  };
  const signup = mode === 'signup';
  return (
    <form className="card" onSubmit={go} style={{ maxWidth: 400, margin: '80px auto' }}>
      <h1>{signup ? 'Créer un compte' : 'Connexion'}</h1>
      <label style={{ marginTop: 14 }}>Email</label>
      <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoFocus required autoComplete="email" />
      <label style={{ marginTop: 10 }}>Mot de passe {signup && <span className="muted">(8 caractères minimum)</span>}</label>
      <input type="password" value={pw} onChange={e => setPw(e.target.value)} required autoComplete={signup ? 'new-password' : 'current-password'} />
      {signup && needCode && (<><label style={{ marginTop: 10 }}>Code d’invitation</label><input value={code} onChange={e => setCode(e.target.value)} /></>)}
      {err && <p className="err">{err}</p>}
      <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn" disabled={busy}>{signup ? 'Créer mon compte' : 'Entrer'}</button>
        <a href="#" className="muted" onClick={e => { e.preventDefault(); setErr(''); setMode(signup ? 'login' : 'signup'); }}>{signup ? 'J’ai déjà un compte' : 'Créer un compte'}</a>
      </div>
    </form>
  );
}

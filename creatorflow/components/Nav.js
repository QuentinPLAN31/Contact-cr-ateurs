'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const LINKS = [['/', 'Pipeline'], ['/creators', 'Créateurs'], ['/sequence', 'Séquence'], ['/scraper', 'Collecte'], ['/settings', 'Réglages']];
const THEMES = { encre: '#2f5bff', lime: '#d7f22c', violet: '#8b6cff', orange: '#ff7a1a' };

export default function Nav() {
  const path = usePathname();
  const [theme, setTheme] = useState('encre');
  useEffect(() => {
    let t = localStorage.getItem('cf-theme') || 'encre';
    if (t === 'light') t = 'encre';
    setTheme(t); document.documentElement.dataset.theme = t;
  }, []);
  const pick = t => { setTheme(t); localStorage.setItem('cf-theme', t); document.documentElement.dataset.theme = t; };
  const logout = async () => { await fetch('/api/logout', { method: 'POST' }); window.location.href = '/login'; };
  if (path === '/login') return null;
  return (
    <header className="top">
      <Link href="/" className="logo"><svg className="mark" viewBox="0 0 64 64" width="26" height="26" aria-hidden="true"><rect width="64" height="64" rx="16" fill="var(--accent)" /><path d="M43.5 24A14 14 0 1 0 43.5 40" fill="none" stroke="var(--accent-ink)" strokeWidth="7" strokeLinecap="round" /><circle cx="47.5" cy="32" r="4.5" fill="var(--accent2)" /></svg>Creator<span>Flow</span></Link>
      <nav>{LINKS.map(([h, l]) => <Link key={h} href={h} className={path === h ? 'on' : ''}>{l}</Link>)}</nav>
      <div className="themes">
        {Object.entries(THEMES).map(([t, c]) => <button key={t} className={'dot' + (theme === t ? ' on' : '')} style={{ background: c }} onClick={() => pick(t)} aria-label={t} />)}
        <button className="btn ghost sm" onClick={logout}>Quitter</button>
      </div>
    </header>
  );
}

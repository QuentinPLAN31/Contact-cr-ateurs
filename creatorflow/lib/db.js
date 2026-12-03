import { createClient } from '@supabase/supabase-js';

export function sb() {
  const g = globalThis;
  if (!g.__sb) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL et SUPABASE_SERVICE_KEY doivent être définies dans les variables d’environnement.');
    g.__sb = createClient(url, key, { auth: { persistSession: false } });
  }
  return g.__sb;
}
// Client séparé pour l'authentification : ne doit jamais partager sa session avec sb().
export function authClient() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL et SUPABASE_SERVICE_KEY doivent être définies dans les variables d’environnement.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export const STATUSES = ['new', 'contacted', 'replied', 'negotiating', 'signed', 'published', 'declined'];

export async function must(q) {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

const DEFAULT_SETTINGS = { daily_cap: '30', footer: 'Pour ne plus recevoir mes messages, réponds simplement « STOP ».' };
const DEFAULT_SEQUENCE = [
  { step: 1, delay_days: 0, subject: 'Collab {{produit}} x {{chaine}} ?', body: "Salut {{prenom}},\n\nJ'ai découvert ta chaîne {{chaine}} et j'aime beaucoup ton contenu.\n\nJe fonde {{produit}} et je pense que ça parlerait à ton audience. Je te propose de tester l'outil gratuitement, et si ça te plaît, on peut monter une collab (commission sur les inscriptions ou vidéo sponsorisée, à voir ensemble).\n\nÇa t'intéresse d'en discuter ? {{lien}}\n\n{{expediteur}}" },
  { step: 2, delay_days: 3, subject: 'Re: Collab {{produit}} x {{chaine}} ?', body: "Salut {{prenom}},\n\nPetite relance sur mon message précédent. Je peux t'envoyer un accès gratuit complet pour que tu te fasses ton avis, sans engagement.\n\n{{expediteur}}" },
  { step: 3, delay_days: 5, subject: 'Dernière relance : {{produit}}', body: "Salut {{prenom}},\n\nDernier message de ma part, je ne veux pas t'embêter. Si une collab t'intéresse un jour, ma porte reste ouverte.\n\n{{expediteur}}" },
];

export async function getSettings(uid) {
  const rows = await must(sb().from('settings').select('key,value').eq('user_id', uid));
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map(r => [r.key, r.value])) };
}

// Séquence de messages propre à chaque compte (créée à la première utilisation).
export async function getSequence(uid) {
  let rows = await must(sb().from('sequence').select('*').eq('user_id', uid).order('step'));
  if (!rows.length) {
    await must(sb().from('sequence').insert(DEFAULT_SEQUENCE.map(s => ({ ...s, user_id: uid }))));
    rows = await must(sb().from('sequence').select('*').eq('user_id', uid).order('step'));
  }
  return rows;
}

export async function addCreators(uid, list, meta = {}) {
  const existing = await must(sb().from('creators').select('email,url').eq('user_id', uid).limit(50000));
  const emails = new Set(existing.map(e => (e.email || '').toLowerCase()).filter(Boolean));
  const urls = new Set(existing.map(e => e.url).filter(Boolean));
  const rows = []; let skipped = 0;
  for (const c of list) {
    const name = (c.name || '').trim();
    const email = (c.email || '').trim() || null;
    const url = (c.url || '').trim() || null;
    if (!name || (email && emails.has(email.toLowerCase())) || (url && urls.has(url))) { skipped++; continue; }
    if (email) emails.add(email.toLowerCase());
    if (url) urls.add(url);
    rows.push({ user_id: uid, ...(meta.job_id ? { job_id: meta.job_id } : {}), ...(meta.theme ? { theme: meta.theme } : {}), website: (c.website || '').trim() || null, name, platform: (c.platform || 'youtube').toLowerCase(), url, email, niche: (c.niche || '').trim() || null, audience: parseInt(c.audience, 10) || 0, notes: (c.notes || '').trim() || null });
  }
  if (rows.length) await must(sb().from('creators').insert(rows));
  return { added: rows.length, skipped };
}

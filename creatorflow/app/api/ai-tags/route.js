import { safe } from '@/lib/api';
import { getUid } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const SYSTEM = `Tu aides à trouver des créateurs de contenu sur TikTok pour une marque.
À partir de la description d'un profil de créateur, tu proposes les hashtags TikTok à explorer pour trouver exactement ce profil.
Règles :
- 12 à 20 hashtags, sans le symbole #, en minuscules, sans espaces ni accents (comme sur TikTok : "pronostictennis").
- Mélange hashtags larges (sujet) et précis (sujet + angle), et utilise la langue du public visé (ajoute quelques équivalents anglais seulement si le profil peut être international).
- Évite les hashtags génériques qui ramènent n'importe quoi (fyp, pourtoi, viral, foryou).
- "exclude" : 3 à 8 mots qui signalent un contenu voisin mais hors sujet (à écarter), en minuscules.
- "theme" : un nom court (2 à 4 mots) pour classer ces créateurs.
Réponds uniquement avec un objet JSON : {"theme": string, "hashtags": string[], "exclude": string[]}`;

async function _POST(req) {
  await getUid();
  const { description } = await req.json();
  const d = String(description || '').trim().slice(0, 1500);
  if (d.length < 8) return Response.json({ error: 'Décris le profil recherché en une ou deux phrases.' }, { status: 400 });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: 'Clé IA manquante : ajoute ANTHROPIC_API_KEY dans les variables d’environnement Vercel (console.anthropic.com), puis redéploie.' }, { status: 500 });
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 800, system: SYSTEM, messages: [{ role: 'user', content: d }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return Response.json({ error: 'Erreur IA : ' + (j.error?.message || 'HTTP ' + r.status) }, { status: 502 });
  const text = (j.content || []).map(c => c.text || '').join('');
  let o; try { o = JSON.parse((text.match(/\{[\s\S]*\}/) || [''])[0]); } catch (_) { return Response.json({ error: 'Réponse IA illisible, réessaie.' }, { status: 502 }); }
  const clean = a => [...new Set((Array.isArray(a) ? a : []).map(x => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^#/, '').replace(/[^a-z0-9_]/g, '')).filter(x => x.length >= 3))];
  const hashtags = clean(o.hashtags).slice(0, 25);
  if (!hashtags.length) return Response.json({ error: 'Aucun hashtag proposé, reformule la description.' }, { status: 502 });
  return Response.json({ theme: String(o.theme || '').slice(0, 60), hashtags, exclude: (Array.isArray(o.exclude) ? o.exclude : []).map(x => String(x).toLowerCase().trim()).filter(Boolean).slice(0, 10) });
}
export const POST = safe(_POST);

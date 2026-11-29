import { addCreators } from '@/lib/db';
import { collectToken } from '@/lib/collect-token';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export async function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }

export async function POST(req) {
  try {
    if (!process.env.APP_PASSWORD) return json({ error: 'APP_PASSWORD non défini' }, 500);
    const body = JSON.parse(await req.text());
    if (body.token !== collectToken()) return json({ error: 'Jeton invalide : recopie le favori depuis la page Collecte.' }, 401);
    const list = (Array.isArray(body.list) ? body.list : []).slice(0, 500).map(c => ({
      name: String(c.name || '').slice(0, 200), platform: String(c.platform || 'tiktok').slice(0, 20), url: String(c.url || '').slice(0, 300),
      email: String(c.email || '').slice(0, 200), website: String(c.website || '').slice(0, 300), niche: String(c.niche || '').slice(0, 100),
      audience: c.audience, notes: String(c.notes || '').slice(0, 300),
    }));
    return json(await addCreators(list));
  } catch (e) { return json({ error: e.message }, 500); }
}

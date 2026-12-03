import { addCreators, sb, must } from '@/lib/db';
import { readCollectToken } from '@/lib/session';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const STATUSES = ['running', 'done', 'error', 'cancelled'];

export async function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }

// Appelé par l'extension : ajoute des créateurs et/ou met à jour la progression d'une tâche.
export async function POST(req) {
  try {
    const body = JSON.parse(await req.text());
    const uid = await readCollectToken(body.token);
    if (!uid) return json({ error: 'Jeton invalide' }, 401);

    // L'extension demande la liste des créateurs TikTok déjà en base pour ne pas les re-analyser
    if (body.known) {
      const rows = await must(sb().from('creators').select('url').eq('user_id', uid).ilike('url', '%tiktok.com/@%').limit(50000));
      const known = rows.map(x => ((x.url || '').match(/tiktok\.com\/@([\w.]+)/i) || [])[1]).filter(Boolean).map(h => h.toLowerCase());
      return json({ known });
    }

    const list = (Array.isArray(body.list) ? body.list : []).slice(0, 500).map(c => ({
      name: String(c.name || '').slice(0, 200), platform: String(c.platform || 'tiktok').slice(0, 20), url: String(c.url || '').slice(0, 300),
      email: String(c.email || '').slice(0, 200), website: String(c.website || '').slice(0, 300), niche: String(c.niche || '').slice(0, 100),
      audience: c.audience, notes: String(c.notes || '').slice(0, 300),
    }));
    let meta = {};
    if (body.job && Number.isInteger(body.job.id)) {
      const jr = await sb().from('scrape_jobs').select('label').eq('user_id', uid).eq('id', body.job.id).single();
      meta = { job_id: body.job.id, theme: jr.data?.label || null };
    }
    const res = list.length ? await addCreators(uid, list, meta) : { added: 0, skipped: 0 };

    let cancelled = false;
    const j = body.job;
    if (j && Number.isInteger(j.id)) {
      const cur = await sb().from('scrape_jobs').select('status').eq('user_id', uid).eq('id', j.id).single();
      cancelled = cur.data?.status === 'cancelled';
      if (!cancelled) {
        const patch = { updated_at: new Date().toISOString() };
        if (STATUSES.includes(j.status)) patch.status = j.status;
        if (Number.isFinite(j.found)) patch.found = j.found;
        if (Number.isFinite(j.added)) patch.added = j.added;
        if (typeof j.message === 'string') patch.message = j.message.slice(0, 300);
        await sb().from('scrape_jobs').update(patch).eq('user_id', uid).eq('id', j.id);
      }
    }
    return json({ ...res, cancelled });
  } catch (e) { return json({ error: e.message }, 500); }
}

import { safe } from '@/lib/api';
import { getUid } from '@/lib/auth';
import { sb, must } from '@/lib/db';
export const dynamic = 'force-dynamic';

async function _GET() {
  const uid = await getUid();
  const jobs = await must(sb().from('scrape_jobs').select('*').eq('user_id', uid).order('id', { ascending: false }).limit(20));
  return Response.json({ jobs });
}
async function _POST(req) {
  const uid = await getUid();
  const b = await req.json();
  if (!['tiktok', 'instagram'].includes(b.platform)) return Response.json({ error: 'Plateforme non supportée' }, { status: 400 });
  if (!String(b.query || '').trim()) return Response.json({ error: 'Ajoute au moins un mot-clé ou hashtag' }, { status: 400 });
  const rows = await must(sb().from('scrape_jobs').insert({
    user_id: uid, platform: b.platform, query: String(b.query).trim(), label: String(b.label || '').trim().slice(0, 80) || null,
    min_followers: parseInt(b.min_followers, 10) || 0, max_followers: parseInt(b.max_followers, 10) || 0,
    max_results: Math.min(parseInt(b.max_results, 10) || 50, 300), status: 'pending', message: 'En attente de l’extension…',
  }).select());
  return Response.json({ ok: true, id: rows[0].id });
}
async function _PATCH(req) {
  const uid = await getUid();
  const { id, status } = await req.json();
  if (status === 'cancelled') await must(sb().from('scrape_jobs').update({ status, message: 'Annulé', updated_at: new Date().toISOString() }).eq('user_id', uid).eq('id', id).in('status', ['pending', 'running']));
  return Response.json({ ok: true });
}
export const GET = safe(_GET);
export const POST = safe(_POST);
export const PATCH = safe(_PATCH);

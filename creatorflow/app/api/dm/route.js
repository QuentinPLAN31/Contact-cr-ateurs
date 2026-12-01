import { safe } from '@/lib/api';
import { getUid } from '@/lib/auth';
import { sb, must, getSettings, getSequence } from '@/lib/db';
import { render, varsFor, logSent } from '@/lib/mail';
export const dynamic = 'force-dynamic';

async function load(uid, id, step) {
  const c = (await must(sb().from('creators').select('*').eq('user_id', uid).eq('id', id)))[0];
  const t = (await getSequence(uid)).find(x => x.step === step);
  return { c, t };
}
async function _GET(req) {
  const uid = await getUid();
  const sp = new URL(req.url).searchParams;
  const { c, t } = await load(uid, sp.get('id'), parseInt(sp.get('step'), 10));
  if (!c || !t) return Response.json({ error: 'Introuvable' }, { status: 404 });
  const s = await getSettings(uid);
  return Response.json({ name: c.name, platform: c.platform, url: c.url, text: render(t.body, varsFor(c, s)) });
}
async function _POST(req) {
  const uid = await getUid();
  const { id, step } = await req.json();
  const { c, t } = await load(uid, id, step);
  if (!c || !t) return Response.json({ error: 'Introuvable' }, { status: 404 });
  const s = await getSettings(uid);
  await logSent(uid, c, step, 'dm', '', render(t.body, varsFor(c, s)));
  return Response.json({ ok: true });
}
export const GET = safe(_GET);
export const POST = safe(_POST);

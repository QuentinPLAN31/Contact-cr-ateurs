import { safe } from '@/lib/api';
import { sb, must, getSequence } from '@/lib/db';
import { getUid } from '@/lib/auth';
export const dynamic = 'force-dynamic';

async function _GET() {
  const uid = await getUid();
  return Response.json(await getSequence(uid));
}
async function _PUT(req) {
  const uid = await getUid();
  const steps = await req.json();
  await must(sb().from('sequence').delete().eq('user_id', uid));
  if (steps.length) await must(sb().from('sequence').insert(steps.map((s, i) => ({ user_id: uid, step: i + 1, delay_days: parseInt(s.delay_days, 10) || 0, subject: s.subject || '', body: s.body || '' }))));
  return Response.json({ ok: true });
}
export const GET = safe(_GET);
export const PUT = safe(_PUT);

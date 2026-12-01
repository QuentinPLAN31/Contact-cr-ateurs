import { safe } from '@/lib/api';
import { getUid } from '@/lib/auth';
import { encrypt } from '@/lib/crypto';
import { sb, must, getSettings } from '@/lib/db';
export const dynamic = 'force-dynamic';

const KEYS = ['sender_name', 'product_name', 'product_url', 'daily_cap', 'footer', 'gmail_user'];
const MASK = '••••••••';

async function _GET() {
  const uid = await getUid();
  const s = await getSettings(uid);
  const has = !!s.gmail_app_password;
  delete s.gmail_app_password;
  return Response.json({ settings: s, hasGmailPassword: has });
}
async function _PUT(req) {
  const uid = await getUid();
  const b = await req.json();
  const rows = KEYS.filter(k => k in b).map(k => ({ user_id: uid, key: k, value: String(b[k] ?? '').trim() }));
  const pw = String(b.gmail_app_password || '').replace(/\s+/g, '');
  if (pw && pw !== MASK.replace(/\s+/g, '')) rows.push({ user_id: uid, key: 'gmail_app_password', value: encrypt(pw) });
  if (rows.length) await must(sb().from('settings').upsert(rows, { onConflict: 'user_id,key' }));
  return Response.json({ ok: true });
}
export const GET = safe(_GET);
export const PUT = safe(_PUT);

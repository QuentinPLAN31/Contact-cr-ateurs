// Sessions signées (HMAC) : aucune dépendance Node, fonctionne aussi dans le middleware.
const enc = new TextEncoder();
export const COOKIE = 'cf_session';
export const secret = () => {
  const s = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_KEY;
  if (!s) throw new Error('SUPABASE_SERVICE_KEY doit être définie dans les variables d’environnement.');
  return s;
};
export async function hmac(msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function makeSession(uid, days = 365) {
  const p = `${uid}.${Date.now() + days * 86400000}`;
  return `${p}.${await hmac('s:' + p)}`;
}
export async function readSession(v) {
  try {
    const [uid, exp, sig] = String(v || '').split('.');
    if (!uid || !exp || !sig || !UUID.test(uid) || Number(exp) < Date.now()) return null;
    return same(await hmac(`s:${uid}.${exp}`), sig) ? uid : null;
  } catch (_) { return null; }
}
// Jeton donné à l'extension : il identifie le compte, sans donner accès au reste de l'app.
export async function makeCollectToken(uid) { return `${uid}.${(await hmac('c:' + uid)).slice(0, 32)}`; }
export async function readCollectToken(t) {
  try {
    const [uid, sig] = String(t || '').split('.');
    if (!uid || !sig || !UUID.test(uid)) return null;
    return same((await hmac('c:' + uid)).slice(0, 32), sig) ? uid : null;
  } catch (_) { return null; }
}

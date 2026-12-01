import crypto from 'crypto';
import { secret } from './session';

// Chiffre les mots de passe d'application Gmail stockés en base (AES-256-GCM).
const key = () => crypto.createHash('sha256').update(secret() + ':enc').digest();
export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
export function decrypt(v) {
  if (!v || !String(v).startsWith('v1:')) return '';
  try {
    const b = Buffer.from(String(v).slice(3), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch (_) { return ''; }
}

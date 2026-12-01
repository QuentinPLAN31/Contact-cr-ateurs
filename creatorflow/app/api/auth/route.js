import { authClient } from '@/lib/db';
import { makeSession, COOKIE } from '@/lib/session';
import { sleep } from '@/lib/mail';

const bad = (error, status = 400, extra = {}) => Response.json({ error, ...extra }, { status });

// Inscription et connexion (les mots de passe sont gérés et hachés par Supabase Auth).
export async function POST(req) {
  try {
    const { mode, email = '', password = '', code = '' } = await req.json();
    const mail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return bad('Adresse email invalide.');
    if (String(password).length < 8) return bad('Le mot de passe doit faire au moins 8 caractères.');
    const c = authClient();
    let uid;
    if (mode === 'signup') {
      if (process.env.SIGNUP_CODE && code !== process.env.SIGNUP_CODE) return bad('Code d’invitation requis ou incorrect.', 403, { needCode: true });
      const { data, error } = await c.auth.admin.createUser({ email: mail, password, email_confirm: true });
      if (error) return bad(/already|registered|exists/i.test(error.message) ? 'Un compte existe déjà avec cet email.' : error.message, 400);
      uid = data.user.id;
    } else {
      const { data, error } = await c.auth.signInWithPassword({ email: mail, password });
      if (error || !data.user) { await sleep(700); return bad('Email ou mot de passe incorrect.', 401); }
      uid = data.user.id;
    }
    const res = Response.json({ ok: true });
    res.headers.append('Set-Cookie', `${COOKIE}=${await makeSession(uid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
    return res;
  } catch (e) { return bad(String(e.message || e), 500); }
}

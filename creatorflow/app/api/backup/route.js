import nodemailer from 'nodemailer';
import { creatorsCsv } from '@/lib/backup';
import { sb, must } from '@/lib/db';
import { decrypt } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

// Appelé chaque jour par Vercel (voir vercel.json) :
// 1) lit la base (ça la garde active, Supabase gratuit met en pause les projets inutilisés),
// 2) envoie à chaque utilisateur qui a configuré Gmail une sauvegarde CSV de ses créateurs.
export async function GET(req) {
  if (!String(req.headers.get('user-agent') || '').includes('vercel-cron')) return Response.json({ error: 'Réservé au planificateur' }, { status: 403 });
  try {
    const rows = await must(sb().from('settings').select('user_id,key,value').in('key', ['gmail_user', 'gmail_app_password']).limit(10000));
    const by = {};
    for (const r of rows) (by[r.user_id] ||= {})[r.key] = r.value;
    let sent = 0;
    for (const [uid, s] of Object.entries(by)) {
      try {
        if (!s.gmail_user || !s.gmail_app_password) continue;
        const { csv, count } = await creatorsCsv(uid);
        if (!count) continue;
        const t = nodemailer.createTransport({ service: 'gmail', auth: { user: s.gmail_user, pass: decrypt(s.gmail_app_password) } });
        const d = new Date().toISOString().slice(0, 10);
        await t.sendMail({
          from: `"CreatorFlow" <${s.gmail_user}>`, to: s.gmail_user, subject: `Sauvegarde CreatorFlow : ${count} créateurs (${d})`,
          text: `Sauvegarde automatique de ta base : ${count} créateurs.\nPour les restaurer : Créateurs > Import CSV.`,
          attachments: [{ filename: `createurs-${d}.csv`, content: '﻿' + csv, contentType: 'text/csv; charset=utf-8' }],
        });
        sent++;
      } catch (_) {}
    }
    return Response.json({ ok: true, users: Object.keys(by).length, sent });
  } catch (e) { return Response.json({ ok: false, error: String(e.message || e) }, { status: 500 }); }
}

import nodemailer from 'nodemailer';
import { sb, must, getSettings, getSequence } from './db';
import { decrypt } from './crypto';

export function render(tpl, vars) {
  return (tpl || '').replace(/{{\s*(\w+)\s*}}/g, (_, k) => vars[k] ?? '');
}

// Lien du produit avec un suivi propre à chaque créateur (UTM), lisible dans ton outil d'analytics.
export function trackedLink(c, url) {
  if (!url) return '';
  try {
    const handle = ((c.url || '').split('/').filter(Boolean).pop() || c.name || String(c.id || '')).replace(/^@/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 40);
    const u = new URL(/^https?:\/\//.test(url) ? url : 'https://' + url);
    u.searchParams.set('utm_source', 'creatorflow');
    u.searchParams.set('utm_medium', c.platform || 'creator');
    u.searchParams.set('utm_campaign', handle);
    return u.toString();
  } catch { return url; }
}

export function varsFor(c, s) {
  const first = (c.name || '').trim().split(/\s+/)[0] || '';
  return { prenom: first, chaine: c.name || '', plateforme: c.platform || '', produit: s.product_name || '', lien: trackedLink(c, s.product_url), expediteur: s.sender_name || '' };
}

export async function sentToday(uid) {
  const d = new Date(); d.setUTCHours(0, 0, 0, 0);
  const { count } = await sb().from('messages').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('ok', true).gte('sent_at', d.toISOString());
  return count || 0;
}

export function checkConfig(s) {
  if (!s.gmail_user || !s.gmail_app_password) return 'Renseigne ton adresse Gmail et ton mot de passe d’application dans Réglages.';
  if (!s.product_name || !s.sender_name) return 'Renseigne le nom du produit et ton nom d’expéditeur dans Réglages.';
  return null;
}

async function getStep(uid, step) {
  return (await getSequence(uid)).find(x => x.step === step);
}

export async function sendStep(uid, creatorId, step, opts = {}) {
  const s = await getSettings(uid);
  const err = checkConfig(s);
  if (err) return { ok: false, error: err };
  const tpl = await getStep(uid, step);
  if (!tpl) return { ok: false, error: 'Étape inexistante' };
  let c;
  if (opts.test) c = { id: 0, name: 'Alex Test', platform: 'youtube', email: s.gmail_user };
  else c = (await must(sb().from('creators').select('*').eq('user_id', uid).eq('id', creatorId)))[0];
  if (!c) return { ok: false, error: 'Créateur introuvable' };
  if (!c.email) return { ok: false, error: 'Pas d’email' };
  const v = varsFor(c, s);
  const subject = render(tpl.subject, v);
  const body = render(tpl.body, v) + (s.footer ? `\n\n--\n${s.footer}` : '');
  try {
    const t = nodemailer.createTransport({ service: 'gmail', auth: { user: s.gmail_user, pass: decrypt(s.gmail_app_password) } });
    await t.sendMail({ from: `"${s.sender_name}" <${s.gmail_user}>`, to: c.email, subject, text: body });
    if (!opts.test) await logSent(uid, c, step, 'email', subject, body);
    return { ok: true };
  } catch (e) {
    if (!opts.test) await sb().from('messages').insert({ user_id: uid, creator_id: c.id, step, channel: 'email', subject, body, ok: false, error: String(e.message || e) });
    return { ok: false, error: String(e.message || e) };
  }
}

export async function logSent(uid, c, step, channel, subject, body) {
  await must(sb().from('messages').insert({ user_id: uid, creator_id: c.id, step, channel, subject, body, ok: true }));
  await must(sb().from('creators').update({ step, last_sent_at: new Date().toISOString(), status: c.status && c.status !== 'new' ? c.status : 'contacted' }).eq('user_id', uid).eq('id', c.id));
}

export async function dueFollowups(uid) {
  const seq = await getSequence(uid);
  const rows = await must(sb().from('creators').select('*').eq('user_id', uid).eq('status', 'contacted').not('last_sent_at', 'is', null));
  const out = { email: [], dm: [] };
  for (const c of rows) {
    const next = seq.find(x => x.step === c.step + 1);
    if (!next) continue;
    const days = (Date.now() - new Date(c.last_sent_at).getTime()) / 86400000;
    if (days < next.delay_days) continue;
    const item = { id: c.id, name: c.name, platform: c.platform, email: c.email, step: next.step };
    (c.email ? out.email : out.dm).push(item);
  }
  return out;
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

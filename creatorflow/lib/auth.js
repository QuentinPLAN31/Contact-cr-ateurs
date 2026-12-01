import { cookies } from 'next/headers';
import { readSession, COOKIE } from './session';

export async function getUid() {
  const uid = await readSession(cookies().get(COOKIE)?.value);
  if (!uid) { const e = new Error('Non autorisé'); e.status = 401; throw e; }
  return uid;
}

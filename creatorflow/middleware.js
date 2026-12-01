import { NextResponse } from 'next/server';
import { readSession, COOKIE } from '@/lib/session';

const OPEN = ['/login', '/api/auth', '/api/ext', '/api/backup'];

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  const isOpen = OPEN.some(p => pathname === p || pathname.startsWith(p + '/'));
  const uid = await readSession(req.cookies.get(COOKIE)?.value);
  if (isOpen) return uid && pathname === '/login' ? NextResponse.redirect(new URL('/', req.url)) : NextResponse.next();
  if (uid) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  return NextResponse.redirect(new URL('/login', req.url));
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|creatorflow-extension.zip).*)'] };

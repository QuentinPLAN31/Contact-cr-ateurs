import { safe } from '@/lib/api';
import { getUid } from '@/lib/auth';
import { makeCollectToken } from '@/lib/session';
export const dynamic = 'force-dynamic';
async function _GET() { return Response.json({ token: await makeCollectToken(await getUid()) }); }
export const GET = safe(_GET);

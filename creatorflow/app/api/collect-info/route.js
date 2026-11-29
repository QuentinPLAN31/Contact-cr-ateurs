import { safe } from '@/lib/api';
import { collectToken } from '@/lib/collect-token';
async function _GET() { return Response.json({ token: collectToken() }); }
export const GET = safe(_GET);

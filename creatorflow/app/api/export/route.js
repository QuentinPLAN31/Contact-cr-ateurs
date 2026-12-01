import { safe } from '@/lib/api';
import { getUid } from '@/lib/auth';
import { creatorsCsv } from '@/lib/backup';

export const dynamic = 'force-dynamic';

async function _GET() {
  const uid = await getUid();
  const { csv } = await creatorsCsv(uid);
  const d = new Date().toISOString().slice(0, 10);
  return new Response('﻿' + csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="createurs-${d}.csv"` } });
}
export const GET = safe(_GET);

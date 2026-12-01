import Papa from 'papaparse';
import { sb, must } from '@/lib/db';

const COLS = ['name', 'email', 'url', 'website', 'niche', 'audience', 'platform', 'notes', 'status', 'step', 'last_sent_at', 'created_at'];

// Tous les créateurs en CSV (réimportable tel quel via « Import CSV »)
export async function creatorsCsv(uid) {
  const rows = await must(sb().from('creators').select('*').eq('user_id', uid).order('id', { ascending: true }).limit(100000));
  const csv = Papa.unparse({ fields: COLS, data: rows.map(r => COLS.map(c => r[c] ?? '')) });
  return { csv, count: rows.length };
}

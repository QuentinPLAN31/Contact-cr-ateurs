import crypto from 'crypto';
export const collectToken = () => crypto.createHash('sha256').update((process.env.APP_PASSWORD || process.env.SUPABASE_SERVICE_KEY || '') + ':collect').digest('hex').slice(0, 32);

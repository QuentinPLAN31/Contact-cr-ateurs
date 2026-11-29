import crypto from 'crypto';
export const collectToken = () => crypto.createHash('sha256').update((process.env.APP_PASSWORD || '') + ':collect').digest('hex').slice(0, 32);

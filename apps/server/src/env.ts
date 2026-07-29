import 'dotenv/config';

export interface ServerEnv {
  port: number;
  databaseUrl: string;
  hmacSecret: string;
  hmacMaxSkewSec: number;
  allowedUserAgent: string;
  allowedInstitutionIds: string[];
}

export function loadServerEnv(): ServerEnv {
  const hmacSecret = (process.env.OJOR_HMAC_APP_SECRET ?? '').trim();
  if (!hmacSecret) {
    throw new Error('OJOR_HMAC_APP_SECRET is required');
  }
  const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  const allow = (process.env.OJOR_ALLOWED_INSTITUTION_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT ?? 8787) || 8787,
    databaseUrl,
    hmacSecret,
    hmacMaxSkewSec: Number(process.env.OJOR_HMAC_MAX_SKEW_SEC ?? 30) || 30,
    allowedUserAgent:
      (process.env.OJOR_ALLOWED_USER_AGENT ?? 'PaieDesktop/1.0 (Tauri; Local-First)').trim(),
    allowedInstitutionIds: allow,
  };
}

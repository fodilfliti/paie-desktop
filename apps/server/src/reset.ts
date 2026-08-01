/**
 * Wipe sync_records + sync_media (first-state empty cloud).
 *
 *   npm run reset -w @paie/server -- --yes
 *   npm run ojor -- reset-server --yes
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadServerEnv } from './env.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function resetSyncData(): Promise<void> {
  const env = loadServerEnv();
  const sqlPath = path.join(__dirname, '../db/reset_sync_data.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  const client = new pg.Client({ connectionString: env.databaseUrl });
  await client.connect();
  try {
    await client.query(sql);
    console.info('[ojor-server] sync tables truncated (first state)');
  } finally {
    await client.end();
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  if (!process.argv.includes('--yes') && !process.argv.includes('--confirm') && !process.argv.includes('--force')) {
    console.error('Refusing to wipe sync DB without --confirm');
    console.error('  npm run reset -w @paie/server -- --confirm');
    console.error('  npm run ojor -- reset-server --confirm');
    process.exit(1);
  }
  resetSyncData().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

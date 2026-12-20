import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadServerEnv } from './env.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function migrate(): Promise<void> {
  const env = loadServerEnv();
  const client = new pg.Client({ connectionString: env.databaseUrl });
  await client.connect();
  try {
    const dbDir = path.join(__dirname, '../db');
    const files = fs
      .readdirSync(dbDir)
      .filter((f) => /^\d+_.*\.sql$/i.test(f))
      .sort();
    for (const f of files) {
      const sql = fs.readFileSync(path.join(dbDir, f), 'utf8');
      await client.query(sql);
      console.info(`[ojor-server] applied ${f}`);
    }
    console.info('[ojor-server] migrations applied');
  } finally {
    await client.end();
  }
}

// Bundled into dist/server.mjs too, where import.meta.url is the server entry — match the file name as well.
const entry = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isDirect =
  entry === fileURLToPath(import.meta.url) && /migrate\.[cm]?[jt]s$/i.test(entry);
if (isDirect) {
  migrate().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

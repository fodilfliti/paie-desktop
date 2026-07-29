import pg from 'pg';
import type { ServerEnv } from './env.ts';

let pool: pg.Pool | null = null;

export function getPool(env: ServerEnv): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({ connectionString: env.databaseUrl });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

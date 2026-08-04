import express from 'express';
import { loadServerEnv } from './env.ts';
import { closePool, getPool } from './db.ts';
import { hmacMiddleware, rateLimit } from './middleware.ts';
import { createSyncRouter } from './routes.ts';
import { migrate } from './migrate.ts';

async function main() {
  const env = loadServerEnv();

  // Ensure schema exists (idempotent)
  try {
    await migrate();
  } catch (e) {
    console.warn('[ojor-server] migrate warning:', e instanceof Error ? e.message : e);
  }

  // Warm pool
  getPool(env);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf.toString('utf8');
      },
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'ojor-sync', e2ee: 'client-only' });
  });

  // Tauri WebView may call localhost as cross-origin
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, User-Agent, X-Paie-Timestamp, X-Paie-Signature, X-Paie-Client',
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(rateLimit(30));
  app.use(hmacMiddleware(env));
  app.use(createSyncRouter(env));

  const server = app.listen(env.port, () => {
    console.info(`[ojor-server] listening on :${env.port} (ciphertext store; no E2EE key)`);
  });

  const shutdown = async () => {
    server.close();
    await closePool();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

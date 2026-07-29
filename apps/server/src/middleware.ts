import type { NextFunction, Request, Response } from 'express';
import type { ServerEnv } from './env.ts';
import { verifyHmacSignature } from './hmac.ts';

declare module 'express-serve-static-core' {
  interface Request {
    rawBody?: string;
  }
}

const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(ip);
    if (!entry || entry.resetAt < now) {
      entry = { count: 0, resetAt: now + 60_000 };
      hits.set(ip, entry);
    }
    entry.count += 1;
    if (entry.count > maxPerMin) {
      res.status(429).json({ error: 'rate-limit' });
      return;
    }
    next();
  };
}

export function hmacMiddleware(env: ServerEnv) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Browsers / WebView2 forbid setting User-Agent via fetch; accept X-Paie-Client instead.
    const ua = req.get('user-agent') ?? '';
    const client = (req.get('x-paie-client') ?? '').trim().toLowerCase();
    const uaOk = Boolean(env.allowedUserAgent) && ua === env.allowedUserAgent;
    const clientOk = client === 'paie-desktop';
    if (env.allowedUserAgent && !uaOk && !clientOk) {
      res.status(403).json({ error: 'bad-user-agent' });
      return;
    }

    const timestamp = req.get('x-paie-timestamp') ?? '';
    const signature = req.get('x-paie-signature') ?? '';
    const pathWithQuery = req.originalUrl || req.url;
    const bodyText = req.rawBody ?? '';

    const result = verifyHmacSignature({
      secret: env.hmacSecret,
      timestamp,
      method: req.method,
      pathWithQuery,
      bodyText,
      signatureHex: signature,
      maxSkewSec: env.hmacMaxSkewSec,
    });

    if (!result.ok) {
      res.status(401).json({ error: 'hmac', reason: result.reason });
      return;
    }
    next();
  };
}

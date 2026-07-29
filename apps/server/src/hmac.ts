import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message, 'utf8').digest('hex');
}

/** Canonical: `${timestamp}.${method}.${pathWithQuery}.${bodySha256Hex}` */
export function buildCanonical(
  timestamp: string,
  method: string,
  pathWithQuery: string,
  bodyText: string,
): string {
  const bh = sha256Hex(bodyText);
  return `${timestamp}.${method.toUpperCase()}.${pathWithQuery}.${bh}`;
}

export function verifyHmacSignature(opts: {
  secret: string;
  timestamp: string;
  method: string;
  pathWithQuery: string;
  bodyText: string;
  signatureHex: string;
  maxSkewSec: number;
  nowMs?: number;
}): { ok: true } | { ok: false; reason: string } {
  const now = opts.nowMs ?? Date.now();
  const ts = Number(opts.timestamp);
  if (!Number.isFinite(ts)) return { ok: false, reason: 'bad-timestamp' };
  const skewMs = Math.abs(now - ts);
  if (skewMs > opts.maxSkewSec * 1000) return { ok: false, reason: 'timestamp-skew' };

  const canonical = buildCanonical(
    opts.timestamp,
    opts.method,
    opts.pathWithQuery,
    opts.bodyText,
  );
  const expected = hmacSha256Hex(opts.secret, canonical);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from((opts.signatureHex || '').toLowerCase(), 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: 'bad-signature' };
  }
  return { ok: true };
}

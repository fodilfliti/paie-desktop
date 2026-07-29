import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCanonical, hmacSha256Hex, verifyHmacSignature } from './hmac.ts';

describe('server HMAC', () => {
  const secret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const ts = '1720000000000';
  const method = 'POST';
  const path = '/api/sync/push';
  const body = '{"institutionId":"wilaya-local-dev","items":[]}';

  it('verifies matching signature', () => {
    const canonical = buildCanonical(ts, method, path, body);
    const sig = hmacSha256Hex(secret, canonical);
    const res = verifyHmacSignature({
      secret,
      timestamp: ts,
      method,
      pathWithQuery: path,
      bodyText: body,
      signatureHex: sig,
      maxSkewSec: 30,
      nowMs: Number(ts),
    });
    assert.equal(res.ok, true);
  });

  it('rejects skew', () => {
    const canonical = buildCanonical(ts, method, path, body);
    const sig = hmacSha256Hex(secret, canonical);
    const res = verifyHmacSignature({
      secret,
      timestamp: ts,
      method,
      pathWithQuery: path,
      bodyText: body,
      signatureHex: sig,
      maxSkewSec: 30,
      nowMs: Number(ts) + 60_000,
    });
    assert.equal(res.ok, false);
  });

  it('rejects bad signature', () => {
    const res = verifyHmacSignature({
      secret,
      timestamp: ts,
      method,
      pathWithQuery: path,
      bodyText: body,
      signatureHex: 'deadbeef',
      maxSkewSec: 30,
      nowMs: Number(ts),
    });
    assert.equal(res.ok, false);
  });
});

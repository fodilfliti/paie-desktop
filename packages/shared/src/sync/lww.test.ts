import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareUpdatedAt, shouldAcceptPush, shouldAcceptRemote } from './lww.ts';

describe('LWW updated_at', () => {
  it('compares ISO strings', () => {
    assert.equal(compareUpdatedAt('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z'), -1);
    assert.equal(compareUpdatedAt('2026-01-02T00:00:00.000Z', '2026-01-01T00:00:00.000Z'), 1);
    assert.equal(compareUpdatedAt('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'), 0);
  });

  it('accepts remote when local missing or older/equal', () => {
    assert.equal(shouldAcceptRemote(null, '2026-01-02T00:00:00.000Z'), true);
    assert.equal(shouldAcceptRemote('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z'), true);
    assert.equal(shouldAcceptRemote('2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z'), true);
    assert.equal(shouldAcceptRemote('2026-01-03T00:00:00.000Z', '2026-01-02T00:00:00.000Z'), false);
  });

  it('push LWW mirrors remote accept', () => {
    assert.equal(shouldAcceptPush(undefined, '2026-07-01T12:00:00.000Z'), true);
    assert.equal(shouldAcceptPush('2026-07-01T12:00:00.000Z', '2026-07-01T11:00:00.000Z'), false);
  });
});

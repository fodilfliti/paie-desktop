import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shouldAcceptPush } from '@paie/shared';

describe('server push LWW helper', () => {
  it('accepts newer or equal', () => {
    assert.equal(shouldAcceptPush(null, '2026-07-01T00:00:00.000Z'), true);
    assert.equal(
      shouldAcceptPush('2026-07-01T00:00:00.000Z', '2026-07-02T00:00:00.000Z'),
      true,
    );
    assert.equal(
      shouldAcceptPush('2026-07-02T00:00:00.000Z', '2026-07-01T00:00:00.000Z'),
      false,
    );
  });
});

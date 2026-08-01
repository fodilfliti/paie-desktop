import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSyncTable } from './tables.ts';
import { shouldAcceptRemote } from './lww.ts';
import { isLocalOnlyUsername } from './userSyncPolicy.ts';

describe('sync users / RBAC (S2)', () => {
  it('includes users and user_roles in SYNC_TABLES', () => {
    assert.equal(isSyncTable('users'), true);
    assert.equal(isSyncTable('user_roles'), true);
    assert.equal(isSyncTable('roles'), false);
  });

  it('keeps ojor_super local-only (default + custom hidden name)', () => {
    assert.equal(isLocalOnlyUsername('ojor_super'), true);
    assert.equal(isLocalOnlyUsername('OJOR_SUPER'), true);
    assert.equal(isLocalOnlyUsername('admin'), false);
    assert.equal(isLocalOnlyUsername('admin', ['admin']), true);
    assert.equal(isLocalOnlyUsername('ojor_super', ['site_root']), false);
  });

  it('LWW on user updated_at (remote wins when newer/equal)', () => {
    const local = '2026-07-01T10:00:00.000Z';
    assert.equal(shouldAcceptRemote(local, '2026-07-01T11:00:00.000Z'), true);
    assert.equal(shouldAcceptRemote(local, local), true);
    assert.equal(shouldAcceptRemote(local, '2026-07-01T09:00:00.000Z'), false);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFamilyCountSyncOps } from './syncFamilyCounts';

describe('syncFamilyCounts', () => {
  it('counts AF under 22 and majoration 10–21', () => {
    const asOf = new Date('2026-09-08T12:00:00');
    const ops = buildFamilyCountSyncOps(
      [{ id: 'e1' }, { id: 'e2' }],
      [
        { employee_id: 'e1', birth_date: '2020-01-01', relation_type: 'child' }, // ~6y AF
        { employee_id: 'e1', birth_date: '2012-01-01', relation_type: 'child' }, // ~14y AF+maj
        { employee_id: 'e1', birth_date: '2000-01-01', relation_type: 'child' }, // ~26y none
        { employee_id: 'e2', birth_date: null, relation_type: 'child' },
      ],
      '2026-09-08T00:00:00.000Z',
      asOf,
    );
    assert.equal(ops.length, 2);
    assert.match(ops[0]!.sql, /children_count=2/);
    assert.match(ops[0]!.sql, /children_over_10=1/);
    assert.match(ops[1]!.sql, /children_count=0/);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildExcludeArchivedFromLatestMonthOps } from './excludeArchivedFromLatestMonth.ts';

describe('excludeArchivedFromLatestMonth', () => {
  it('soft-deletes slips and lines for archived in latest month only', () => {
    const ops = buildExcludeArchivedFromLatestMonthOps('2026-12-13T00:00:00.000Z');
    assert.equal(ops.length, 2);
    assert.match(ops[0]!.sql, /payslip_lines/);
    assert.match(ops[1]!.sql, /payslips/);
    for (const op of ops) {
      assert.match(op.sql, /status_code,'1'\)='0'/);
      assert.match(op.sql, /MAX\(r2\.year \* 100 \+ r2\.month\)/);
      assert.match(op.sql, /status='imported'/);
      assert.match(op.sql, /is_deleted=1/);
    }
  });
});

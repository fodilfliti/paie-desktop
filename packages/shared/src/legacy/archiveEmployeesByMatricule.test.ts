import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildArchiveEmployeesByMatriculeOps,
  normalizeArchiveMatricule,
  uniqueNormalizedMatricules,
} from './archiveEmployeesByMatricule.ts';

describe('archiveEmployeesByMatricule', () => {
  it('pads short Excel matricules', () => {
    assert.equal(normalizeArchiveMatricule('31370'), '031370');
    assert.equal(normalizeArchiveMatricule('031370'), '031370');
    assert.equal(normalizeArchiveMatricule(' 30-775 '), '030775');
  });

  it('dedupes list', () => {
    assert.deepEqual(uniqueNormalizedMatricules(['31370', '031370', '']), ['031370']);
  });

  it('builds status_code=0 update', () => {
    const ops = buildArchiveEmployeesByMatriculeOps(['31370'], '2026-11-05T00:00:00.000Z');
    assert.equal(ops.length, 1);
    assert.match(ops[0]!.sql, /status_code='0'/);
    assert.match(ops[0]!.sql, /031370/);
  });
});

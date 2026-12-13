import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  parseParadoxCatSecOrigine,
  resolveParadoxCategoryNo,
} from './paradoxCatSec';

describe('paradoxCatSec', () => {
  it('parses Delphi fixed positions (new_cat at copy 7,2)', () => {
    assert.deepEqual(parseParadoxCatSecOrigine('15-1  16'), {
      originCatSec: '15-1',
      newCategory: 16,
    });
    assert.deepEqual(parseParadoxCatSecOrigine('10-1  8'), {
      originCatSec: '10-1',
      newCategory: 8,
    });
    assert.deepEqual(parseParadoxCatSecOrigine('11-01 12'), {
      originCatSec: '11-0',
      newCategory: 12,
    });
    assert.equal(resolveParadoxCategoryNo('15-1  16', '15'), 16);
    assert.equal(resolveParadoxCategoryNo(null, '15'), 15);
    assert.equal(resolveParadoxCategoryNo('', '07'), 7);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sortPaymentWorkers } from './sortPaymentWorkers';

describe('sortPaymentWorkers', () => {
  it('orders big→small by indexNo, then degree, then postePoints, then fullName', () => {
    const sorted = sortPaymentWorkers([
      { indexNo: 500, degree: 10, postePoints: 0, fullName: 'ب' },
      { indexNo: 498, degree: 20, postePoints: 0, fullName: 'ج' },
      { indexNo: 498, degree: 10, postePoints: 5, fullName: 'ب' },
      { indexNo: 498, degree: 10, postePoints: 0, fullName: 'أ' },
      { indexNo: 498, degree: 10, postePoints: 0, fullName: 'ب' },
      { indexNo: null, degree: 1, postePoints: 0, fullName: 'ز' },
    ]);
    assert.deepEqual(
      sorted.map((s) => `${s.indexNo}|${s.degree}|${s.postePoints}|${s.fullName}`),
      [
        '500|10|0|ب',
        '498|20|0|ج',
        '498|10|5|ب',
        '498|10|0|أ',
        '498|10|0|ب',
        'null|1|0|ز',
      ],
    );
  });
});

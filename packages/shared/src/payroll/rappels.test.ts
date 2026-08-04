/**
 * RAP unit tests — point-value rappel aggregation.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRappelDocument,
  listMonthsInclusive,
  type RappelMonthInput,
} from './rappels';
import { buildRappelHtml } from './rappelsHtml';

function m(partial: Partial<RappelMonthInput> & { employeeId: string }): RappelMonthInput {
  return {
    matricule: partial.matricule ?? partial.employeeId,
    fullName: partial.fullName ?? 'عامل',
    year: partial.year ?? 2026,
    month: partial.month ?? 1,
    paidSp: partial.paidSp ?? 10000,
    paidPrimes: partial.paidPrimes ?? 1000,
    paidNet: partial.paidNet ?? 9000,
    dueSp: partial.dueSp ?? 11000,
    duePrimes: partial.duePrimes ?? 1100,
    dueNet: partial.dueNet ?? 10000,
    ...partial,
  };
}

describe('rappels', () => {
  it('listMonthsInclusive spans years', () => {
    assert.deepEqual(listMonthsInclusive(2025, 11, 2026, 2), [
      { year: 2025, month: 11 },
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ]);
  });

  it('aggregates per employee and skips zero net delta', () => {
    const doc = buildRappelDocument({
      fromYear: 2026,
      fromMonth: 1,
      toYear: 2026,
      toMonth: 2,
      oldPointValue: 45,
      newPointValue: 50,
      months: [
        m({ employeeId: 'a', month: 1, paidNet: 9000, dueNet: 10000 }),
        m({ employeeId: 'a', month: 2, paidNet: 9000, dueNet: 10000 }),
        m({
          employeeId: 'b',
          fullName: 'صفر',
          paidNet: 5000,
          dueNet: 5000,
          paidSp: 5000,
          dueSp: 5000,
          paidPrimes: 0,
          duePrimes: 0,
        }),
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.headcount, 1);
    assert.equal(doc!.rows[0]!.monthsCount, 2);
    assert.equal(doc!.totalDeltaNet, 2000);
    assert.match(buildRappelHtml(doc!, 'fr'), /rappels/i);
  });

  it('null when no positive delta rows', () => {
    assert.equal(
      buildRappelDocument({
        fromYear: 2026,
        fromMonth: 1,
        toYear: 2026,
        toMonth: 1,
        oldPointValue: 45,
        newPointValue: 45,
        months: [m({ employeeId: 'a', paidNet: 1, dueNet: 1, paidSp: 1, dueSp: 1 })],
      }),
      null,
    );
  });
});

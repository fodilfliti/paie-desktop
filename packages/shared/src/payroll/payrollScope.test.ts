/**
 * Scope filter golden tests (worker type + payment method).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterByPayrollScope,
  matchesPayrollScope,
  type PayrollListScope,
} from './payrollScope';

describe('payrollScope', () => {
  const titCcp = {
    employment_type: 'titulaire',
    filiere_code: 'technique',
    payment_method_code: 'CCP',
  };
  const contOrder = {
    employment_type: 'contractuel',
    filiere_code: 'contractuel',
    payment_method_code: 'ORDER',
  };

  it('all + all includes everyone', () => {
    const scope: PayrollListScope = { workerScope: 'all', paymentMethodCode: 'all' };
    assert.equal(matchesPayrollScope(titCcp, scope), true);
    assert.equal(matchesPayrollScope(contOrder, scope), true);
  });

  it('titulaire excludes contractuel', () => {
    const scope: PayrollListScope = { workerScope: 'titulaire', paymentMethodCode: 'all' };
    assert.equal(matchesPayrollScope(titCcp, scope), true);
    assert.equal(matchesPayrollScope(contOrder, scope), false);
  });

  it('CCP payment filter', () => {
    const scope: PayrollListScope = { workerScope: 'all', paymentMethodCode: 'CCP' };
    assert.equal(matchesPayrollScope(titCcp, scope), true);
    assert.equal(matchesPayrollScope(contOrder, scope), false);
  });

  it('filterByPayrollScope', () => {
    const rows = filterByPayrollScope([titCcp, contOrder], {
      workerScope: 'contractuel',
      paymentMethodCode: 'ORDER',
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0], contOrder);
  });
});

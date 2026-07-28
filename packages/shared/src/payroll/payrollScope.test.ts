/**
 * Scope filter golden tests (worker type + payment channel).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterByPayrollScope,
  matchesPayrollScope,
  paymentChannelOf,
  type PayrollListScope,
} from './payrollScope';

describe('paymentChannelOf', () => {
  it('maps CCP / TRESOR|ORDER / rest→BANKS', () => {
    assert.equal(paymentChannelOf('CCP'), 'CCP');
    assert.equal(paymentChannelOf('TRESOR'), 'TRESOR');
    assert.equal(paymentChannelOf('ORDER'), 'TRESOR');
    assert.equal(paymentChannelOf('BEA'), 'BANKS');
    assert.equal(paymentChannelOf('BNA'), 'BANKS');
    assert.equal(paymentChannelOf(null), 'BANKS');
  });
});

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
  const titBea = {
    employment_type: 'titulaire',
    filiere_code: 'administratif',
    payment_method_code: 'BEA',
  };

  it('all + all includes everyone', () => {
    const scope: PayrollListScope = { workerScope: 'all', paymentChannel: 'all' };
    assert.equal(matchesPayrollScope(titCcp, scope), true);
    assert.equal(matchesPayrollScope(contOrder, scope), true);
  });

  it('titulaire excludes contractuel', () => {
    const scope: PayrollListScope = { workerScope: 'titulaire', paymentChannel: 'all' };
    assert.equal(matchesPayrollScope(titCcp, scope), true);
    assert.equal(matchesPayrollScope(contOrder, scope), false);
  });

  it('CCP channel filter', () => {
    const scope: PayrollListScope = { workerScope: 'all', paymentChannel: 'CCP' };
    assert.equal(matchesPayrollScope(titCcp, scope), true);
    assert.equal(matchesPayrollScope(contOrder, scope), false);
    assert.equal(matchesPayrollScope(titBea, scope), false);
  });

  it('TRESOR channel includes ORDER', () => {
    const scope: PayrollListScope = { workerScope: 'all', paymentChannel: 'TRESOR' };
    assert.equal(matchesPayrollScope(contOrder, scope), true);
    assert.equal(
      matchesPayrollScope({ ...titCcp, payment_method_code: 'TRESOR' }, scope),
      true,
    );
    assert.equal(matchesPayrollScope(titCcp, scope), false);
    assert.equal(matchesPayrollScope(titBea, scope), false);
  });

  it('BANKS channel = all other banks', () => {
    const scope: PayrollListScope = { workerScope: 'all', paymentChannel: 'BANKS' };
    assert.equal(matchesPayrollScope(titBea, scope), true);
    assert.equal(matchesPayrollScope(titCcp, scope), false);
    assert.equal(matchesPayrollScope(contOrder, scope), false);
  });

  it('filterByPayrollScope', () => {
    const rows = filterByPayrollScope([titCcp, contOrder, titBea], {
      workerScope: 'all',
      paymentChannel: 'BANKS',
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0], titBea);
  });
});

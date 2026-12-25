import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  chainIrgBands,
  DEFAULT_PAYROLL_CONFIG,
  fromDisplayValue,
  mergePayrollConfig,
  parsePayrollParamsBundle,
  serializePayrollParamsBundle,
  toDisplayValue,
  validatePayrollConfig,
} from './payrollConfig';

describe('payroll params display units', () => {
  it('percent is typed as a plain number (9 → 0.09)', () => {
    assert.equal(toDisplayValue('percent', 0.09), 9);
    assert.equal(fromDisplayValue('percent', 9), 0.09);
    assert.equal(fromDisplayValue('percent', 22.5), 0.225);
  });

  it('contract IEP is shown as % per year (14 ‰ → 1.4)', () => {
    assert.equal(toDisplayValue('permilleYear', 14), 1.4);
    assert.equal(fromDisplayValue('permilleYear', 1.4), 14);
  });
});

describe('payroll params validation', () => {
  it('defaults are valid', () => {
    assert.deepEqual(validatePayrollConfig(mergePayrollConfig(DEFAULT_PAYROLL_CONFIG)), []);
  });

  it('rejects percent above 100 and non-numbers', () => {
    const cfg = mergePayrollConfig({ ...DEFAULT_PAYROLL_CONFIG, cnasEmployeeRate: 1.5 });
    assert.ok(validatePayrollConfig(cfg).some((e) => e.path === 'cnasEmployeeRate'));
    const bad = { ...mergePayrollConfig(DEFAULT_PAYROLL_CONFIG), afPerChild: Number.NaN };
    assert.ok(validatePayrollConfig(bad).some((e) => e.path === 'afPerChild'));
  });

  it('rejects broken IRG chains and keeps a chained table valid', () => {
    const base = mergePayrollConfig(DEFAULT_PAYROLL_CONFIG);
    const gap = base.irgBands.map((b) => ({ ...b }));
    gap[2]!.annualFrom = 500000;
    assert.ok(validatePayrollConfig({ ...base, irgBands: gap }).some((e) => e.path.startsWith('irgBands')));

    const added = chainIrgBands([
      ...base.irgBands.slice(0, -1),
      { annualFrom: 0, annualTo: 7680000, rate: 0.35 },
      { annualFrom: 0, annualTo: null, rate: 0.4 },
    ]);
    assert.deepEqual(validatePayrollConfig({ ...base, irgBands: added }), []);
    assert.equal(added[added.length - 1]!.annualFrom, 7680000);
  });

  it('import refuses an invalid bundle', () => {
    const text = serializePayrollParamsBundle(
      { ...mergePayrollConfig(DEFAULT_PAYROLL_CONFIG), cnasEmployeeRate: 2 },
      [],
    );
    assert.throws(() => parsePayrollParamsBundle(text));
  });
});
